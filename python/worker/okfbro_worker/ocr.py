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

import faulthandler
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
# Se uma etapa do OCR passar deste tempo, a pilha de todas as threads vai para o stderr.
# Não interrompe nada: só mostra onde o motor está parado.
OCR_STACK_AFTER_S = 60

_lock = threading.Lock()
_engine: Any = None


class OcrUnavailable(Exception):
    """O motor não roda neste pacote: falta o rapidocr ou o onnxruntime."""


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


def _arm_stack_dump() -> None:
    """Agenda a pilha de todas as threads para daqui a OCR_STACK_AFTER_S. Sem descritor de
    arquivo no stderr (um teste que o troca por texto, por exemplo), não agenda nada."""
    try:
        faulthandler.dump_traceback_later(OCR_STACK_AFTER_S, file=sys.stderr)
    except (AttributeError, OSError, ValueError):
        pass


@contextmanager
def watched(step: str) -> Iterator[None]:
    """Mede uma etapa do OCR. Se ela passar de OCR_STACK_AFTER_S, grava no stderr a pilha de
    todas as threads, para mostrar onde o motor parou. Não interrompe a etapa."""
    _log(f"{step}...")
    started = time.perf_counter()
    _arm_stack_dump()
    try:
        yield
    finally:
        faulthandler.cancel_dump_traceback_later()
        _log(f"{step}: {time.perf_counter() - started:.1f} s")


def version() -> str | None:
    try:
        return importlib.metadata.version("rapidocr")
    except importlib.metadata.PackageNotFoundError:
        return None


def available() -> bool:
    return version() is not None


def _get_engine() -> Any:
    global _engine
    with _lock:
        if _engine is None:
            try:
                from rapidocr import RapidOCR
            except ImportError as exc:
                raise OcrUnavailable(f"o OCR não está instalado neste computador: {exc}") from exc
            _log("criando o motor, que carrega os modelos")
            started = time.perf_counter()
            _engine = RapidOCR(params={"Rec.lang_type": LANGUAGE, "Global.log_level": "warning"})
            _log(f"motor criado em {time.perf_counter() - started:.1f} s")
        return _engine


def render(page: Any) -> Any:
    """Página renderizada a OCR_DPI, como array numpy em BGR (a ordem que o OpenCV usa)."""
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
    with watched("reconhecendo a página"):
        output = _get_engine()(image)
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
