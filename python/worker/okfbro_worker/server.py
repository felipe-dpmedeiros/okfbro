"""Servidor JSON-RPC 2.0 por stdin/stdout, uma mensagem JSON por linha.

O processo principal do Electron abre o worker e manda pedidos. O worker
responde na mesma ordem e manda notificações `progress` durante pedidos
longos. Nada além das mensagens vai para o stdout: logs vão para o stderr.

Cancelamento: a notificação `$/cancelRequest {id}` (convenção do LSP) é lida
por outra thread enquanto um pedido roda. O pedido para no próximo aviso de
progresso, entre páginas, e responde com o erro -32800. Se não parar, o app
mata o processo e abre outro.
"""

from __future__ import annotations

import contextlib
import faulthandler
import importlib.metadata
import json
import os
import platform
import queue
import sys
import threading
import time
import traceback
from pathlib import Path
from typing import Any, BinaryIO, Callable, NoReturn

import pypdfium2 as pdfium

from . import __version__, audit, docx, ocr, pdf
from .errors import (
    INTERNAL_ERROR,
    INVALID_PARAMS,
    INVALID_REQUEST,
    METHOD_NOT_FOUND,
    PARSE_ERROR,
    REQUEST_CANCELLED,
    WorkerError,
    invalid_params,
)

Handler = Callable[[dict, Callable[[int, int, str], None]], Any]


def _docling_version() -> str | None:
    try:
        return importlib.metadata.version("docling")
    except importlib.metadata.PackageNotFoundError:
        return None


def info(_params: dict, _progress) -> dict:
    return {
        "worker": __version__,
        "python": platform.python_version(),
        "executable": sys.executable,
        "platform": platform.platform(),
        "engines": {
            "basic": {"available": True, "pdfium": pdfium.version.PDFIUM_INFO.build, "pypdfium2": str(pdfium.version.PYPDFIUM_INFO)},
            "docx": {"available": True},
            "docling": {"available": _docling_version() is not None, "version": _docling_version()},
            "ocr": {"available": ocr.available(), "engine": "rapidocr", "version": ocr.version(), "model": ocr.MODEL, "language": ocr.LANGUAGE},
        },
    }


def _kind(params: dict) -> str:
    kind = params.get("kind")
    if kind in ("pdf", "docx"):
        return kind
    suffix = Path(str(params.get("path") or "")).suffix.lower()
    if suffix == ".pdf":
        return "pdf"
    if suffix == ".docx":
        return "docx"
    raise WorkerError("unsupported", f"tipo de arquivo não suportado: {suffix or 'sem extensão'}")


def convert(params: dict, progress) -> dict:
    kind = _kind(params)
    engine = params.get("engine") or "basic"
    if kind == "docx":
        return docx.convert(params, progress)
    if engine == "basic":
        return pdf.convert(params, progress)
    if engine == "docling":
        if _docling_version() is None:
            raise WorkerError("engine_unavailable", "o motor Docling não está instalado neste computador")
        raise WorkerError("engine_unavailable", "o motor Docling ainda não está ligado neste protótipo")
    raise invalid_params(f"motor desconhecido: {engine}")


def source_text(params: dict, _progress) -> dict:
    kind = _kind(params)
    pages = pdf.page_texts(params.get("path")) if kind == "pdf" else docx.plain_text(params.get("path"))
    return {"kind": kind, "pages": pages}


def _page_numbers(value: Any, name: str) -> list[int]:
    if value is None:
        return []
    if not (isinstance(value, list) and all(isinstance(n, int) and not isinstance(n, bool) and n >= 1 for n in value)):
        raise invalid_params(f"{name} é uma lista de páginas a partir de 1")
    return value


def compare(params: dict, _progress) -> dict:
    markdown = params.get("markdown")
    if not isinstance(markdown, str):
        raise invalid_params("markdown é obrigatório")
    pages = params.get("pages")
    if pages is None:
        pages = source_text(params, _progress)["pages"]
    elif not (isinstance(pages, list) and all(isinstance(page, str) for page in pages)):
        raise invalid_params("pages é uma lista de textos")
    ignore = params.get("ignore_lines") or []
    thresholds = params.get("thresholds") or None
    ocr_pages = _page_numbers(params.get("ocr_pages"), "ocr_pages")
    unread_pages = _page_numbers(params.get("unread_pages"), "unread_pages")
    return audit.compare(pages, markdown, ignore, thresholds, ocr_pages, unread_pages)


METHODS: dict[str, Handler] = {
    "worker.info": info,
    "pdf.inspect": lambda params, _progress: pdf.inspect(params.get("path")),
    "pdf.render_page": lambda params, _progress: pdf.render_page(params),
    "document.text": source_text,
    "document.convert": convert,
    "audit.compare": compare,
}


# Um pedido que passa deste tempo tem a pilha de todas as threads escrita no stderr. Não
# interrompe nada: só mostra onde o worker está parado.
REQUEST_STACK_AFTER_S = 60


def _log(message: str) -> None:
    """Linha de diagnóstico no stderr. O app a mostra com o prefixo [worker]."""
    print(message, file=sys.stderr, flush=True)


def _request_label(line: bytes) -> tuple[str, Any]:
    """Método e id de um pedido, só para o log. Um pedido que não é JSON vira "(inválido)"."""
    try:
        message = json.loads(line.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return "(inválido)", None
    if not isinstance(message, dict):
        return "(inválido)", None
    return str(message.get("method", "?")), message.get("id")


def _arm_request_stack() -> None:
    try:
        faulthandler.dump_traceback_later(REQUEST_STACK_AFTER_S, file=sys.stderr)
    except (AttributeError, OSError, ValueError):
        pass  # stderr sem descritor de arquivo (um teste que o troca por texto, por exemplo)


class Server:
    def __init__(self, stdin: BinaryIO, stdout: BinaryIO) -> None:
        self.stdin = stdin
        self.stdout = stdout
        self.inbox: queue.Queue[bytes | None] = queue.Queue()
        self.cancelled: set[Any] = set()
        self.lock = threading.Lock()

    def send(self, message: dict) -> None:
        self.stdout.write((json.dumps(message, ensure_ascii=False) + "\n").encode("utf-8"))
        self.stdout.flush()

    def error(self, request_id: Any, code: int, message: str, data: dict | None = None) -> None:
        payload: dict[str, Any] = {"code": code, "message": message}
        if data:
            payload["data"] = data
        self.send({"jsonrpc": "2.0", "id": request_id, "error": payload})

    def handle(self, line: bytes) -> bool:
        """Trata uma linha. Devolve False quando o worker deve parar."""
        try:
            message = json.loads(line.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.error(None, PARSE_ERROR, f"JSON inválido: {exc}")
            return True
        if not isinstance(message, dict) or message.get("jsonrpc") != "2.0" or not isinstance(message.get("method"), str):
            self.error(message.get("id") if isinstance(message, dict) else None, INVALID_REQUEST, "pedido JSON-RPC inválido")
            return True
        request_id = message.get("id")
        method = message["method"]
        params = message.get("params") or {}
        if method == "shutdown":
            if request_id is not None:
                self.send({"jsonrpc": "2.0", "id": request_id, "result": None})
            return False
        handler = METHODS.get(method)
        if handler is None:
            if request_id is not None:
                self.error(request_id, METHOD_NOT_FOUND, f"método desconhecido: {method}")
            return True
        if not isinstance(params, dict):
            self.error(request_id, INVALID_PARAMS, "params precisa ser um objeto")
            return True

        def check() -> None:
            with self.lock:
                stop = request_id in self.cancelled
            if stop:
                raise WorkerError("cancelled", "cancelado a pedido do app", code=REQUEST_CANCELLED)

        def progress(done: int, total: int, text: str) -> None:
            check()
            if request_id is not None:
                self.send({"jsonrpc": "2.0", "method": "progress", "params": {"id": request_id, "done": done, "total": total, "message": text}})

        try:
            check()
            result = handler(params, progress)
        except WorkerError as exc:
            if request_id is not None:
                self.error(request_id, exc.code, str(exc), exc.data)
            return True
        except Exception as exc:  # noqa: BLE001 - qualquer falha vira resposta, o worker continua vivo
            traceback.print_exc(file=sys.stderr)
            if request_id is not None:
                self.error(request_id, INTERNAL_ERROR, f"erro interno: {exc}", {"kind": "internal"})
            return True
        finally:
            with self.lock:
                self.cancelled.discard(request_id)
        if request_id is not None:
            self.send({"jsonrpc": "2.0", "id": request_id, "result": result})
        return True

    def read(self) -> None:
        """Thread de leitura: separa os cancelamentos e enfileira o resto."""
        for line in self.stdin:
            if not line.strip():
                continue
            if b"$/cancelRequest" in line:
                try:
                    message = json.loads(line.decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    message = None
                if isinstance(message, dict) and message.get("method") == "$/cancelRequest":
                    params = message.get("params")
                    if isinstance(params, dict):
                        with self.lock:
                            self.cancelled.add(params.get("id"))
                    continue
            self.inbox.put(line)
        self.inbox.put(None)

    def serve(self) -> None:
        threading.Thread(target=self.read, name="stdin", daemon=True).start()
        while True:
            line = self.inbox.get()
            if line is None or not self.timed_handle(line):
                break

    def timed_handle(self, line: bytes) -> bool:
        """handle() com um aviso de início e outro de fim por pedido, no stderr."""
        method, request_id = _request_label(line)
        _log(f"pedido {method} ({request_id}) começou")
        started = time.perf_counter()
        _arm_request_stack()
        try:
            return self.handle(line)
        finally:
            faulthandler.cancel_dump_traceback_later()
            _log(f"pedido {method} ({request_id}) terminou em {time.perf_counter() - started:.1f} s")


def main() -> NoReturn:
    stdout = sys.stdout.buffer
    # Qualquer print de biblioteca vai para o stderr e não corrompe o protocolo.
    sys.stdout = sys.stderr
    # Se o processo cair (falha nativa, por exemplo), a pilha vai para o stderr em vez de sumir.
    faulthandler.enable(file=sys.stderr)
    code = 0
    try:
        Server(sys.stdin.buffer, stdout).serve()
    except BaseException:  # noqa: BLE001 - o erro vai para o stderr e a saída abaixo acontece mesmo assim
        code = 1
        with contextlib.suppress(OSError, ValueError):
            traceback.print_exc(file=sys.stderr)
    # Depois de um `shutdown` com o stdin ainda aberto, a thread de leitura fica
    # parada no stdin, segurando o lock dele. Na finalização normal o Python
    # espera esse lock por 1 s e aborta ("_enter_buffered_busy"); no Windows isso
    # pode abrir o Relatório de Erros. Por isso o worker sai direto, sem a
    # finalização, depois de esvaziar o stdout e o stderr.
    for stream in (stdout, sys.stderr):
        with contextlib.suppress(OSError, ValueError):
            stream.flush()
    os._exit(code)
