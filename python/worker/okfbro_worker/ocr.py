"""OCR de páginas digitalizadas com o RapidOCR.

O motor é o PP-OCRv6 multilíngue, que vem dentro do pacote `rapidocr`: nenhum
modelo é baixado, nem na instalação nem na primeira conversão. O idioma é
português (`Rec.lang_type = "pt"`), que mantém os acentos. O modelo chinês do
PP-OCRv4 foi descartado: lia "Visão" como "Visao" e "coração" como "coracao".

Medido a 150 a 300 DPI, em página limpa e em cópia torta, borrada e comprimida:
similaridade entre 0,997 e 1,0 com o texto de referência, e de 0,4 a 0,9 s por
página no Mac de desenvolvimento.

O motor roda num processo filho (`ocr_child.py`), não no worker. Na CI do Windows,
o import do numpy levou cerca de 2 min, e enquanto ele carregava o worker ficou
parado: um prazo dentro do próprio processo não funcionava. Com o filho, o worker
espera com prazo e encerra o filho se ele travar.

O filho só sobe quando a primeira página digitalizada chega: um PDF sem páginas
digitalizadas não carrega o numpy nem o motor.
"""

from __future__ import annotations

import atexit
import importlib.metadata
import json
import queue
import subprocess
import sys
import threading
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

OCR_DPI = 200
LANGUAGE = "pt"
MODEL = "PP-OCRv6 small, multilíngue (pt)"
# Prazos do processo filho. Carregar o numpy e o motor levou cerca de 2 min na CI do Windows,
# então o prazo para ficar pronto tem folga. Uma página que passa do prazo está travada.
OCR_READY_TIMEOUT_S = 300
OCR_PAGE_TIMEOUT_S = 120

_CHILD_SCRIPT = Path(__file__).with_name("ocr_child.py")
_child: _Child | None = None
_broken: Exception | None = None  # por que o OCR não funciona mais neste processo


class OcrUnavailable(Exception):
    """O motor não roda neste computador: falta um pacote, ou o processo do OCR não respondeu."""


@dataclass(frozen=True)
class Line:
    text: str
    score: float
    x0: float  # pixels da imagem renderizada; origem no canto superior esquerdo
    y0: float
    x1: float
    y1: float


@dataclass(frozen=True)
class Rendered:
    """Página em BGR, linha após linha e sem preenchimento: é o que o processo filho recebe."""

    data: bytes
    height: int
    width: int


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


class _Stalled(Exception):
    """O processo filho não respondeu no prazo."""


class _Gone(Exception):
    """O processo filho terminou, ou não dá mais para falar com ele."""


class _Child:
    """O processo filho do OCR, falando por linhas com o worker (protocolo em ocr_child.py)."""

    def __init__(self) -> None:
        extra: dict[str, Any] = {}
        if sys.platform == "win32":
            extra["creationflags"] = subprocess.CREATE_NO_WINDOW  # o worker não tem console
        self._proc = subprocess.Popen(
            [sys.executable, "-I", str(_CHILD_SCRIPT)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            **extra,
        )
        self._answers: queue.Queue[dict[str, Any] | None] = queue.Queue()
        self._next_id = 0
        self._reader = threading.Thread(target=self._read, name="ocr-leitura", daemon=True)
        self._reader.start()

    def _read(self) -> None:
        # Uma thread só lê a saída. Assim a espera do worker tem prazo, mesmo com o filho parado.
        try:
            for line in self._proc.stdout:
                try:
                    self._answers.put(json.loads(line))
                except ValueError:
                    continue  # linha que não é do protocolo: não derruba a leitura
        except (OSError, ValueError):
            pass  # o pipe fechou: o filho acabou
        finally:
            self._proc.stdout.close()
            self._answers.put(None)

    def answer(self, timeout: float) -> dict[str, Any]:
        try:
            answer = self._answers.get(timeout=timeout)
        except queue.Empty:
            raise _Stalled() from None
        if answer is None:
            raise _Gone()
        return answer

    def request(self, page: Rendered, timeout: float) -> dict[str, Any]:
        self._next_id += 1
        header = {"id": self._next_id, "bytes": len(page.data), "shape": [page.height, page.width, 3]}
        try:
            self._proc.stdin.write(json.dumps(header).encode("ascii") + b"\n")
            self._proc.stdin.write(page.data)
            self._proc.stdin.flush()
        except OSError as exc:
            raise _Gone() from exc
        return self.answer(timeout)

    def stop(self, graceful: bool = True) -> None:
        # Fechar a entrada faz o filho sair sozinho. Se ele não sair no prazo, ou se não for para
        # esperar, mata. Só depois de o filho morrer o leitor termina e fecha a saída.
        try:
            self._proc.stdin.close()
        except OSError:
            pass
        if graceful:
            try:
                self._proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._proc.kill()
        else:
            self._proc.kill()
        self._proc.wait()
        self._reader.join(timeout=5)


def _failure_of(answer: dict[str, Any]) -> Exception:
    message = str(answer.get("message") or "erro desconhecido")
    if answer.get("kind") == "unavailable":
        return OcrUnavailable(message)
    return RuntimeError(f"o OCR falhou: {message}")


def _break(error: Exception, child: _Child) -> Exception:
    """O processo do OCR não serve mais: encerra-o e deixa o OCR indisponível neste processo."""
    global _child, _broken
    _log(f"o processo do OCR foi encerrado: {error}")
    child.stop(graceful=False)
    if _child is child:
        _child = None
    _broken = error
    return error


def _ready_child() -> _Child:
    """O processo filho com o motor pronto. O primeiro uso o sobe e espera o motor, com prazo."""
    global _child
    if _broken is not None:
        raise _broken
    if _child is None:
        child = _Child()
        try:
            answer = child.answer(OCR_READY_TIMEOUT_S)
        except _Stalled:
            raise _break(OcrUnavailable(f"o carregamento do OCR passou de {OCR_READY_TIMEOUT_S} s"), child) from None
        except _Gone:
            raise _break(OcrUnavailable("o processo do OCR terminou antes de carregar o motor"), child) from None
        if answer.get("event") != "ready":
            raise _break(_failure_of(answer), child)
        _child = child
    return _child


def _packed_rows(pixels: bytes, width: int, height: int, stride: int) -> bytes:
    """Só os pixels de cada linha: o bitmap do pdfium pode ter bytes de preenchimento no fim da linha."""
    row = width * 3
    if stride == row:
        return pixels[: row * height]
    return b"".join(pixels[start : start + row] for start in range(0, stride * height, stride))


def render(page: Any) -> Rendered:
    """Página a OCR_DPI, em BGR. A cópia é feita aqui, antes de o pdfium liberar o bitmap."""
    import pypdfium2.raw as raw

    with watched("renderizando a página para o OCR"):
        bitmap = page.render(scale=OCR_DPI / 72, force_bitmap_format=raw.FPDFBitmap_BGR)
        try:
            height, width, stride = bitmap.height, bitmap.width, bitmap.stride
            pixels = bytes(bitmap.buffer)
        finally:
            bitmap.close()
    return Rendered(data=_packed_rows(pixels, width, height, stride), height=height, width=width)


def _to_line(item: dict[str, Any]) -> Line:
    xs = [point[0] for point in item["box"]]
    ys = [point[1] for point in item["box"]]
    return Line(text=item["text"], score=float(item["score"]), x0=min(xs), y0=min(ys), x1=max(xs), y1=max(ys))


def recognize(page: Rendered) -> list[Line]:
    """Linhas de texto da página, na ordem que o motor devolve (sem reordenar)."""
    child = _ready_child()
    try:
        answer = child.request(page, OCR_PAGE_TIMEOUT_S)
    except _Stalled:
        raise _break(OcrUnavailable(f"o OCR não respondeu em {OCR_PAGE_TIMEOUT_S} s nesta página"), child) from None
    except _Gone:
        raise _break(OcrUnavailable("o processo do OCR parou"), child) from None
    if not answer.get("ok"):
        raise RuntimeError(f"o OCR falhou: {answer.get('message')}")
    return [_to_line(item) for item in answer["lines"]]


def _close() -> None:
    """Encerra o processo filho ao sair do worker."""
    global _child
    if _child is not None:
        _child.stop()
        _child = None


atexit.register(_close)
