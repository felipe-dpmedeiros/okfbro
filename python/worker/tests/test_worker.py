from __future__ import annotations

import base64
import contextlib
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from okfbro_worker import audit, docx, pdf, server
from okfbro_worker.png import SIGNATURE

from samples import EXPECTED_ARCHITECTURE_MD, EXPECTED_DOCX_MD, architecture_pdf, make_docx

WORKER_DIR = Path(__file__).resolve().parents[1]


def no_progress(_done: int, _total: int, _message: str) -> None:
    return None


class PdfTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.pdf = self.dir / "sistema-x.pdf"
        self.pdf.write_bytes(architecture_pdf())

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_inspect(self) -> None:
        info = pdf.inspect(str(self.pdf))
        self.assertEqual(info["pages"], 3)
        self.assertEqual(info["title"], "Arquitetura do Sistema X")
        self.assertEqual(info["document_date"], "2026-11-30")
        self.assertTrue(info["sha256"].startswith("sha256:"))
        self.assertEqual([p["images"] for p in info["page_info"]], [0, 1, 0])
        self.assertEqual(info["pages_without_text"], [])

    def test_convert_basic(self) -> None:
        assets = self.dir / "assets"
        result = pdf.convert({"path": str(self.pdf), "asset_dir": str(assets), "asset_prefix": "assets/sistema-x"}, no_progress)
        self.assertEqual(result["markdown"], EXPECTED_ARCHITECTURE_MD)
        self.assertEqual(result["figures"][0]["file"], "p02-fig1.png")
        self.assertEqual((assets / "p02-fig1.png").read_bytes()[:8], SIGNATURE)
        self.assertEqual(result["document_date"], "2026-11-30")
        removed = sorted(set(result["removed_lines"]))
        self.assertEqual(removed, ["Empresa X — Confidencial", "Página 1 de 3", "Página 2 de 3", "Página 3 de 3"])
        pages = {tuple(entry["pages"]) for entry in result["sourcemap"]}
        self.assertEqual(pages, {(1,), (2,), (3,)})

    def test_render_page(self) -> None:
        page = pdf.render_page({"path": str(self.pdf), "page": 2, "scale": 1})
        self.assertEqual((page["width"], page["height"]), (595, 842))
        self.assertEqual(base64.b64decode(page["png_base64"])[:8], SIGNATURE)

    def test_errors(self) -> None:
        from okfbro_worker.errors import WorkerError

        with self.assertRaises(WorkerError) as too_far:
            pdf.render_page({"path": str(self.pdf), "page": 4})
        self.assertEqual(too_far.exception.kind, "invalid_params")

        with self.assertRaises(WorkerError) as missing:
            pdf.inspect(str(self.dir / "nao-existe.pdf"))
        self.assertEqual(missing.exception.kind, "file_not_found")
        fake = self.dir / "falso.pdf"
        fake.write_text("não sou PDF")
        with self.assertRaises(WorkerError) as broken:
            pdf.inspect(str(fake))
        self.assertEqual(broken.exception.kind, "not_pdf")
        with self.assertRaises(WorkerError) as relative:
            pdf.inspect("relativo.pdf")
        self.assertEqual(relative.exception.kind, "invalid_params")


class MarkdownTests(unittest.TestCase):
    def test_one_sentence_per_line(self) -> None:
        from okfbro_worker.markdown import Block, render, split_sentences

        text = "O Sr. Silva aprovou a versão 3. Ela vale desde 2027. Veja a fig. 2 e o art. 5. 2. não vira lista."
        self.assertEqual(
            split_sentences(text),
            ["O Sr. Silva aprovou a versão 3.", "Ela vale desde 2027.", "Veja a fig. 2 e o art. 5. 2. não vira lista."],
        )
        markdown, sourcemap = render([Block("paragraph", "Primeira frase. Segunda frase?", [1]), Block("item", "Item um. Item dois.", [1], ordered=True, marker="10.")])
        self.assertEqual(markdown, "Primeira frase.\nSegunda frase?\n\n10. Item um.\n    Item dois.\n")
        self.assertEqual([entry["lines"] for entry in sourcemap], [[1, 2], [4, 5]])


class AuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.TemporaryDirectory()
        path = Path(cls.tmp.name) / "sistema-x.pdf"
        path.write_bytes(architecture_pdf())
        cls.pages = pdf.page_texts(str(path))
        cls.removed = pdf.convert({"path": str(path)}, no_progress)["removed_lines"]

    @classmethod
    def tearDownClass(cls) -> None:
        cls.tmp.cleanup()

    def test_faithful_conversion_passes(self) -> None:
        report = audit.compare(self.pages, EXPECTED_ARCHITECTURE_MD, self.removed)
        self.assertEqual(report["verdict"], "ok")
        self.assertEqual(report["coverage"], 1.0)
        self.assertEqual(report["invented_ratio"], 0.0)
        self.assertEqual(report["missing_spans"], [])
        self.assertEqual(report["invented_numbers"], [])

    def test_missing_paragraph_is_reported_with_page(self) -> None:
        markdown = EXPECTED_ARCHITECTURE_MD.replace("Este documento descreve a versão 3 da arquitetura.\n\n", "")
        report = audit.compare(self.pages, markdown, self.removed)
        self.assertEqual(report["verdict"], "revisar")
        self.assertLess(report["coverage"], 0.97)
        self.assertEqual(report["missing_spans"][0]["page"], 1)
        self.assertIn("este documento descreve", report["missing_spans"][0]["text"])

    def test_invented_text_and_numbers(self) -> None:
        markdown = EXPECTED_ARCHITECTURE_MD.replace("42 segundos.", "24 segundos. O sistema também envia relatórios diários para a diretoria.")
        report = audit.compare(self.pages, markdown, self.removed)
        self.assertEqual(report["verdict"], "revisar")
        self.assertEqual(report["invented_numbers"], ["24"])
        self.assertIn("42", report["missing_numbers"])
        self.assertTrue(any("relatórios diários" in span["text"] for span in report["invented_spans"]))
        self.assertEqual(report["invented_spans"][0]["line"], 5)


class DocxTests(unittest.TestCase):
    def test_convert_and_audit(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "teste.docx"
            make_docx(path)
            result = docx.convert({"path": str(path)}, no_progress)
            self.assertEqual(result["markdown"], EXPECTED_DOCX_MD)
            self.assertEqual(result["title"], "Documento de Teste")
            self.assertEqual(result["document_date"], "2026-11-20")
            report = audit.compare(docx.plain_text(str(path)), result["markdown"])
            self.assertEqual(report["verdict"], "ok")
            self.assertEqual(report["coverage"], 1.0)


class ServerTests(unittest.TestCase):
    def test_json_rpc_over_stdio(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sistema-x.pdf"
            path.write_bytes(architecture_pdf())
            requests = [
                {"jsonrpc": "2.0", "id": 1, "method": "worker.info"},
                {"jsonrpc": "2.0", "id": 2, "method": "pdf.inspect", "params": {"path": str(path)}},
                {"jsonrpc": "2.0", "id": 3, "method": "nada"},
                {"jsonrpc": "2.0", "id": 4, "method": "document.convert", "params": {"path": str(path)}},
                {"jsonrpc": "2.0", "id": 5, "method": "pdf.inspect", "params": {"path": "relativo.pdf"}},
                {"jsonrpc": "2.0", "method": "$/cancelRequest", "params": {"id": 7}},
                {"jsonrpc": "2.0", "id": 7, "method": "document.convert", "params": {"path": str(path)}},
                {"jsonrpc": "2.0", "id": 8, "method": "pdf.render_page", "params": {"path": str(path), "page": 1, "scale": 0.5}},
                {"jsonrpc": "2.0", "id": 6, "method": "shutdown"},
            ]
            payload = "\n".join(json.dumps(r) for r in requests[:2]) + "\n{ruim\n" + "\n".join(json.dumps(r) for r in requests[2:]) + "\n"
            run = subprocess.run(
                [sys.executable, "-m", "okfbro_worker"],
                input=payload.encode(),
                capture_output=True,
                cwd=WORKER_DIR,
                timeout=60,
                check=True,
            )
            messages = [json.loads(line) for line in run.stdout.decode().splitlines()]
            responses = {m.get("id"): m for m in messages if "id" in m}
            progress = [m for m in messages if m.get("method") == "progress"]
            self.assertTrue(responses[1]["result"]["engines"]["basic"]["available"])
            self.assertEqual(responses[1]["result"]["executable"], sys.executable)
            self.assertEqual(responses[2]["result"]["pages"], 3)
            self.assertEqual(responses[None]["error"]["code"], -32700)
            self.assertEqual(responses[3]["error"]["code"], -32601)
            self.assertIn("# Arquitetura do Sistema X", responses[4]["result"]["markdown"])
            self.assertEqual(responses[5]["error"]["data"]["kind"], "invalid_params")
            self.assertEqual(responses[7]["error"]["code"], -32800)
            self.assertEqual(responses[7]["error"]["data"]["kind"], "cancelled")
            self.assertEqual(responses[8]["result"]["width"], 298)
            self.assertIsNone(responses[6]["result"])
            self.assertTrue(progress and all(p["params"]["id"] == 4 for p in progress))

    def test_each_request_logs_its_start_and_end(self) -> None:
        # Numa falha de CI, esses avisos mostram qual pedido começou e não terminou.
        request = json.dumps({"jsonrpc": "2.0", "id": 7, "method": "worker.info"}) + "\n"
        stdout = io.BytesIO()
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            server.Server(io.BytesIO(request.encode()), stdout).serve()
        self.assertIn("pedido worker.info (7) começou", log.getvalue())
        self.assertRegex(log.getvalue(), r"pedido worker\.info \(7\) terminou em \d+\.\d s")
        self.assertIn('"id": 7', stdout.getvalue().decode())

    def test_shutdown_with_stdin_still_open(self) -> None:
        # A thread de leitura fica parada no stdin aberto. Antes, o Python abortava
        # ao encerrar ("_enter_buffered_busy"), com o código -6 no macOS.
        with subprocess.Popen(
            [sys.executable, "-m", "okfbro_worker"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=WORKER_DIR,
        ) as child:
            child.stdin.write(b'{"jsonrpc": "2.0", "id": 1, "method": "shutdown"}\n')
            child.stdin.flush()
            try:
                code = child.wait(timeout=30)
            except subprocess.TimeoutExpired:
                child.kill()
                raise
            out = child.stdout.read()
            err = child.stderr.read()
        self.assertEqual(code, 0, err.decode(errors="replace"))
        self.assertEqual(json.loads(out), {"jsonrpc": "2.0", "id": 1, "result": None})
        self.assertNotIn(b"Fatal Python error", err)


if __name__ == "__main__":
    unittest.main()
