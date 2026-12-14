"""Processo do OCR. O numpy e o RapidOCR carregam aqui, fora do worker.

O worker fala com este processo por linhas. Na entrada: um cabeçalho JSON com
`id`, `bytes` e `shape` (altura, largura, 3), seguido dos bytes BGR da página.
Na saída: uma linha JSON por resposta. A primeira é `event` ("ready" ou "error");
as seguintes trazem `id` e `ok` para cada página. O que o motor imprimir vai
para o stderr, que o app mostra no log. O processo sai sozinho quando a entrada fecha.
"""

from __future__ import annotations

import json
import sys
import time
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

LANGUAGE = "pt"


def _log(message: str) -> None:
    print(f"[ocr] {message}", file=sys.stderr, flush=True)


@contextmanager
def _timed(step: str) -> Iterator[None]:
    _log(f"{step}...")
    started = time.perf_counter()
    try:
        yield
    finally:
        _log(f"{step}: {time.perf_counter() - started:.1f} s")


def _lines(output: Any) -> list[dict[str, Any]]:
    texts = list(output.txts or [])
    scores = [float(score) for score in (output.scores or [])]
    boxes = [] if output.boxes is None else list(output.boxes)
    lines = []
    for text, score, box in zip(texts, scores, boxes):
        text = str(text).strip()
        if text:
            lines.append({"text": text, "score": score, "box": [[float(x), float(y)] for x, y in box]})
    return lines


def main() -> int:
    protocol = sys.stdout.buffer
    sys.stdout = sys.stderr  # o que o motor imprimir não pode sair pelo protocolo

    def send(message: dict[str, Any]) -> None:
        protocol.write((json.dumps(message) + "\n").encode("ascii"))
        protocol.flush()

    try:
        with _timed("importando o numpy"):
            import numpy as np
        with _timed("importando o RapidOCR"):
            from rapidocr import RapidOCR
        _log("criando o motor, que carrega os modelos")
        started = time.perf_counter()
        engine = RapidOCR(params={"Rec.lang_type": LANGUAGE, "Global.log_level": "warning"})
        _log(f"motor criado em {time.perf_counter() - started:.1f} s")
    except ImportError as exc:
        send({"event": "error", "kind": "unavailable", "message": f"o OCR não está instalado neste computador: {exc}"})
        return 0
    except Exception as exc:  # noqa: BLE001 - qualquer falha do motor vai para o worker
        send({"event": "error", "kind": "failed", "message": str(exc)})
        return 0
    send({"event": "ready"})

    requests = sys.stdin.buffer
    while True:
        header = requests.readline()
        if not header:
            return 0
        request = json.loads(header)
        data = requests.read(request["bytes"])
        if len(data) != request["bytes"]:
            return 0
        try:
            image = np.frombuffer(data, dtype=np.uint8).reshape(request["shape"]).copy()
            with _timed("reconhecendo a página"):
                output = engine(image)
            send({"id": request["id"], "ok": True, "lines": _lines(output)})
        except Exception as exc:  # noqa: BLE001 - uma página com erro não derruba o processo
            send({"id": request["id"], "ok": False, "message": str(exc)})


if __name__ == "__main__":
    sys.exit(main())
