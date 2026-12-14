"""Erros com código, para virar respostas JSON-RPC."""

from __future__ import annotations

from typing import Any

PARSE_ERROR = -32700
INVALID_REQUEST = -32600
METHOD_NOT_FOUND = -32601
INVALID_PARAMS = -32602
INTERNAL_ERROR = -32603
APP_ERROR = -32000
REQUEST_CANCELLED = -32800


class WorkerError(Exception):
    """Falha esperada (arquivo ausente, PDF protegido...). `kind` vai para o app."""

    def __init__(self, kind: str, message: str, code: int = APP_ERROR, data: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.kind = kind
        self.code = code
        self.data = {"kind": kind, **(data or {})}


def invalid_params(message: str) -> WorkerError:
    return WorkerError("invalid_params", message, code=INVALID_PARAMS)
