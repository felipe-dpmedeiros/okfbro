"""OCR de páginas digitalizadas com o RapidOCR.

O motor é o PP-OCRv6 multilíngue, que vem dentro do pacote `rapidocr`: nenhum
modelo é baixado, nem na instalação nem na primeira conversão. O idioma é
português (`Rec.lang_type = "pt"`), que mantém os acentos. O modelo chinês do
PP-OCRv4 foi descartado: lia "Visão" como "Visao" e "coração" como "coracao".

Medido a 150 a 300 DPI, em página limpa e em cópia torta, borrada e comprimida:
similaridade entre 0,997 e 1,0 com o texto de referência, e de 0,4 a 0,9 s por
página no Mac de desenvolvimento.

O import é tardio: um PDF sem páginas digitalizadas não carrega o motor.
"""

from __future__ import annotations

import importlib.metadata
import sys
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any

OCR_DPI = 200
LANGUAGE = "pt"
MODEL = "PP-OCRv6 small, multilíngue (pt)"
# Prazo para o numpy e o motor carregarem. Na CI do Windows, o primeiro `import numpy`
# ficou parado por mais de 3 minutos, sem erro. Passado o prazo, a página sai sem OCR,
# com aviso, e o worker segue em vez de travar a conversão inteira.
OCR_LOAD_TIMEOUT_S = 120

_lock = threading.Lock()
_loader: threading.Thread | None = None  # o thread que carrega o numpy e o motor
_loaded: dict[str, Any] = {}  # "engine", ou "erro", quando o carregamento termina
_timed_out = False  # passou do prazo: as páginas seguintes não esperam de novo


class OcrUnavailable(Exception):
    """O motor não roda neste computador: falta um pacote, ou o carregamento não terminou."""


@dataclass(frozen=True)
class Line:
    text: str
    score: float
    x0: float  # pixels da imagem renderizada; origem no canto superior esquerdo
    y0: float
    x1: float
    y1: float


def _log(message: str) -> None:
    """Linha de diagnóstico no stderr. O app mostra essas linhas quando a conferência reprova."""
    print(f"[ocr] {message}", file=sys.stderr, flush=True)


@contextmanager
def watched(step: str) -> Iterator[None]:
    """Grava no stderr quando uma etapa do OCR começa e quanto tempo ela levou."""
    _log(f"{step}...")
    started = time.perf_counter()
    try:
        yield
    finally:
        _log(f"{step}: {time.perf_counter() - started:.1f} s")


def version() -> str | None:
    try:
        return importlib.metadata.version("rapidocr")
    except importlib.metadata.PackageNotFoundError:
        return None


def available() -> bool:
    return version() is not None


def _build_engine() -> Any:
    """Importa o numpy e o RapidOCR e cria o motor. Pode levar segundos, ou travar (ver OCR_LOAD_TIMEOUT_S)."""
    with watched("importando o numpy"):
        import numpy  # noqa: F401
    with watched("importando o RapidOCR"):
        from rapidocr import RapidOCR
    _log("criando o motor, que carrega os modelos")
    started = time.perf_counter()
    engine = RapidOCR(params={"Rec.lang_type": LANGUAGE, "Global.log_level": "warning"})
    _log(f"motor criado em {time.perf_counter() - started:.1f} s")
    return engine


def _load_engine() -> None:
    """Corpo do thread de carregamento: guarda o motor, ou o motivo de não haver motor, em `_loaded`."""
    try:
        _loaded["engine"] = _build_engine()
    except ImportError as exc:
        _loaded["erro"] = OcrUnavailable(f"o OCR não está instalado neste computador: {exc}")
    except Exception as exc:
        _loaded["erro"] = exc


def _ensure_ready() -> Any:
    """O motor, pronto. Quem espera fica no máximo OCR_LOAD_TIMEOUT_S; depois disso o OCR fica indisponível."""
    global _loader, _timed_out
    with _lock:
        if "engine" in _loaded:
            return _loaded["engine"]
        if "erro" in _loaded:
            raise _loaded["erro"]
        if _timed_out:
            raise OcrUnavailable(f"o carregamento do OCR passou de {OCR_LOAD_TIMEOUT_S} s e não terminou")
        if _loader is None:
            _loader = threading.Thread(target=_load_engine, name="ocr-carregamento", daemon=True)
            _loader.start()
        loader = _loader
    loader.join(OCR_LOAD_TIMEOUT_S)
    with _lock:
        if "engine" in _loaded:
            return _loaded["engine"]
        if "erro" in _loaded:
            raise _loaded["erro"]
        if loader.is_alive():
            _timed_out = True
            _log(f"o carregamento passou de {OCR_LOAD_TIMEOUT_S} s; o OCR fica desligado neste processo")
            raise OcrUnavailable(f"o carregamento do OCR passou de {OCR_LOAD_TIMEOUT_S} s e não terminou")
        raise OcrUnavailable("o carregamento do OCR terminou sem motor")


def render(page: Any) -> Any:
    """Página renderizada a OCR_DPI, como array numpy em BGR (a ordem que o OpenCV usa)."""
    _ensure_ready()  # o numpy só é importado aqui, depois do carregamento com prazo
    import numpy as np
    import pypdfium2.raw as raw

    with watched("renderizando a página para o OCR"):
        bitmap = page.render(scale=OCR_DPI / 72, force_bitmap_format=raw.FPDFBitmap_BGR)
        try:
            view = np.ndarray((bitmap.height, bitmap.width, 3), dtype=np.uint8, buffer=bitmap.buffer, strides=(bitmap.stride, 3, 1))
            # Cópia de verdade. Sem ela, quando a linha já é contínua, o array apontaria para a
            # memória do pdfium, que o close() libera logo abaixo.
            return np.array(view, copy=True, order="C")
        finally:
            bitmap.close()


def recognize(image: Any) -> list[Line]:
    """Linhas de texto da imagem, na ordem que o motor devolve (sem reordenar)."""
    engine = _ensure_ready()
    with watched("reconhecendo a página"):
        output = engine(image)
    texts = list(output.txts or [])
    scores = [float(score) for score in (output.scores or [])]
    boxes = [] if output.boxes is None else list(output.boxes)
    lines: list[Line] = []
    for text, score, box in zip(texts, scores, boxes):
        text = str(text).strip()
        if not text:
            continue
        xs = [float(point[0]) for point in box]
        ys = [float(point[1]) for point in box]
        lines.append(Line(text=text, score=score, x0=min(xs), y0=min(ys), x1=max(xs), y1=max(ys)))
    return lines
