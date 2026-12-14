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
import threading
from dataclasses import dataclass
from typing import Any

OCR_DPI = 200
LANGUAGE = "pt"
MODEL = "PP-OCRv6 small, multilíngue (pt)"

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
            _engine = RapidOCR(params={"Rec.lang_type": LANGUAGE, "Global.log_level": "warning"})
        return _engine


def render(page: Any) -> Any:
    """Página renderizada a OCR_DPI, como array numpy em BGR (a ordem que o OpenCV usa)."""
    import numpy as np
    import pypdfium2.raw as raw

    bitmap = page.render(scale=OCR_DPI / 72, force_bitmap_format=raw.FPDFBitmap_BGR)
    try:
        view = np.ndarray((bitmap.height, bitmap.width, 3), dtype=np.uint8, buffer=bitmap.buffer, strides=(bitmap.stride, 3, 1))
        return np.ascontiguousarray(view)
    finally:
        bitmap.close()


def recognize(image: Any) -> list[Line]:
    """Linhas de texto da imagem, na ordem que o motor devolve (sem reordenar)."""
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
