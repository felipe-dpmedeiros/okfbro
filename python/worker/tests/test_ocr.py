"""OCR de páginas digitalizadas: leitura com acentos, aviso, desligar e a auditoria."""

from __future__ import annotations

import tempfile
import time
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest import mock

from okfbro_worker import audit, ocr, pdf, server
from okfbro_worker.errors import WorkerError

from samples import architecture_pdf

FIXTURES = Path(__file__).resolve().parent / "fixtures"
SCANNED = FIXTURES / "escaneado-pt.pdf"
SCANNED_TEXT = [
    "Arquitetura do Sistema X",
    "1. Visão geral",
    "O sistema de pagamentos processa até 3.500 transações por minuto,",
    "com disponibilidade de 99,9% ao mês, medida pelo painel de operação.",
    "Os limites de cada serviço estão descritos na tabela 2, em São Paulo.",
]


def no_progress(_done: int, _total: int, _message: str) -> None:
    return None


class ScannedPageTests(unittest.TestCase):
    def convert(self, **options) -> dict:
        with tempfile.TemporaryDirectory() as tmp:
            params = {"path": str(SCANNED), "asset_dir": str(Path(tmp) / "assets"), "asset_prefix": "assets/digitalizado", **options}
            return pdf.convert(params, no_progress)

    def test_reads_the_scanned_page_with_accents(self) -> None:
        result = self.convert()
        for line in SCANNED_TEXT:
            self.assertIn(line, result["markdown"])
        self.assertEqual(result["ocr"]["engine"], "rapidocr")
        self.assertEqual([page["page"] for page in result["ocr"]["pages"]], [1])
        self.assertGreater(result["ocr"]["pages"][0]["confidence"], 0.9)
        kinds = {warning["kind"] for warning in result["warnings"]}
        self.assertIn("ocr_done", kinds)
        self.assertNotIn("ocr_needed", kinds)
        self.assertEqual(result["stats"]["ocr_pages"], 1)

    def test_ocr_page_does_not_keep_the_scan_as_a_figure(self) -> None:
        # A figura da página digitalizada pediria uma descrição pendente em cada página.
        result = self.convert()
        self.assertNotIn("![", result["markdown"])
        self.assertEqual(result["figures"], [])

    def test_rendered_page_is_packed_bgr(self) -> None:
        # O processo do OCR recebe só os pixels, linha após linha, sem o preenchimento do pdfium.
        doc = pdf.open_pdf(str(SCANNED))
        try:
            page = doc[0]
            try:
                rendered = ocr.render(page)
            finally:
                page.close()
        finally:
            doc.close()
        self.assertIsInstance(rendered.data, bytes)
        self.assertEqual(len(rendered.data), rendered.height * rendered.width * 3)

    def test_ocr_can_be_turned_off(self) -> None:
        result = self.convert(ocr=False)
        self.assertIsNone(result["ocr"])
        kinds = {warning["kind"] for warning in result["warnings"]}
        self.assertIn("ocr_needed", kinds)
        self.assertEqual(len(result["figures"]), 1)

    def test_text_pdf_does_not_load_ocr(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sistema-x.pdf"
            path.write_bytes(architecture_pdf())
            result = pdf.convert({"path": str(path), "asset_dir": str(Path(tmp) / "assets")}, no_progress)
        self.assertIsNone(result["ocr"])
        self.assertEqual(result["stats"]["ocr_pages"], 0)

    def test_info_reports_the_bundled_engine(self) -> None:
        info = server.info({}, no_progress)
        self.assertEqual(info["engines"]["ocr"]["engine"], "rapidocr")
        self.assertEqual(info["engines"]["ocr"]["language"], "pt")
        self.assertTrue(info["engines"]["ocr"]["available"])


class PackedRowsTests(unittest.TestCase):
    def test_padding_at_the_end_of_each_row_is_dropped(self) -> None:
        # Duas linhas de 2 pixels BGR (6 bytes), cada uma seguida de 2 bytes de preenchimento (stride 8).
        pixels = bytes([1, 2, 3, 4, 5, 6, 9, 9, 7, 8, 9, 10, 11, 12, 9, 9])
        self.assertEqual(ocr._packed_rows(pixels, width=2, height=2, stride=8), bytes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))

    def test_rows_without_padding_are_kept_as_they_are(self) -> None:
        pixels = bytes(range(12))
        self.assertEqual(ocr._packed_rows(pixels, width=2, height=2, stride=6), pixels)


READY = 'import json\nprint(json.dumps({"event": "ready"}), flush=True)\n'
SILENT = "import time\ntime.sleep(60)\n"
EXITS = "import sys\nsys.exit(3)\n"
UNAVAILABLE = 'import json\nprint(json.dumps({"event": "error", "kind": "unavailable", "message": "sem rapidocr"}), flush=True)\n'
FAILED = 'import json\nprint(json.dumps({"event": "error", "kind": "failed", "message": "modelo corrompido"}), flush=True)\n'
# Fica pronto, lê a página e depois não responde nunca.
STALL_ON_PAGE = READY + (
    "import json, sys, time\n"
    'header = json.loads(sys.stdin.buffer.readline())\n'
    'sys.stdin.buffer.read(header["bytes"])\n'
    "time.sleep(60)\n"
)
# Fica pronto e responde erro a cada página; o processo segue vivo.
REFUSE_EACH_PAGE = READY + (
    "import sys\n"
    "while True:\n"
    "    header = sys.stdin.buffer.readline()\n"
    "    if not header:\n"
    "        break\n"
    "    request = json.loads(header)\n"
    '    sys.stdin.buffer.read(request["bytes"])\n'
    "    print(json.dumps({'id': request['id'], 'ok': False, 'message': 'sem texto'}), flush=True)\n"
)


def _page() -> ocr.Rendered:
    return ocr.Rendered(data=bytes(4 * 4 * 3), height=4, width=4)


@contextmanager
def _child_script(script: str, **limits):
    """Usa um processo filho de mentira, com os prazos pedidos, e encerra o que sobrar ao sair."""
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "filho.py"
        path.write_text(script, encoding="utf-8")
        with mock.patch.multiple(ocr, _child=None, _broken=None, _CHILD_SCRIPT=path, **limits):
            try:
                yield
            finally:
                ocr._close()


class OcrChildTests(unittest.TestCase):
    """O OCR roda num processo filho com prazos: um filho parado não prende o worker."""

    def test_child_that_never_gets_ready_is_given_up_at_the_deadline(self) -> None:
        with _child_script(SILENT, OCR_READY_TIMEOUT_S=0.5):
            with self.assertRaises(ocr.OcrUnavailable):
                ocr.recognize(_page())
            started = time.perf_counter()
            with self.assertRaises(ocr.OcrUnavailable):
                ocr.recognize(_page())  # o motivo fica guardado: não sobe outro filho nem espera de novo
            self.assertLess(time.perf_counter() - started, 0.2)
            self.assertIsNone(ocr._child)

    def test_child_that_exits_before_ready_is_unavailable(self) -> None:
        with _child_script(EXITS, OCR_READY_TIMEOUT_S=10):
            with self.assertRaises(ocr.OcrUnavailable):
                ocr.recognize(_page())

    def test_missing_package_in_the_child_is_unavailable(self) -> None:
        with _child_script(UNAVAILABLE, OCR_READY_TIMEOUT_S=10):
            with self.assertRaises(ocr.OcrUnavailable) as caught:
                ocr.recognize(_page())
        self.assertIn("sem rapidocr", str(caught.exception))

    def test_engine_error_in_the_child_is_a_failure_not_an_unavailability(self) -> None:
        with _child_script(FAILED, OCR_READY_TIMEOUT_S=10):
            with self.assertRaises(RuntimeError) as caught:
                ocr.recognize(_page())
        self.assertNotIsInstance(caught.exception, ocr.OcrUnavailable)
        self.assertIn("modelo corrompido", str(caught.exception))

    def test_page_without_an_answer_gets_the_child_killed(self) -> None:
        with _child_script(STALL_ON_PAGE, OCR_READY_TIMEOUT_S=10, OCR_PAGE_TIMEOUT_S=0.5):
            with self.assertRaises(ocr.OcrUnavailable):
                ocr.recognize(_page())
            self.assertIsNone(ocr._child)
            started = time.perf_counter()
            with self.assertRaises(ocr.OcrUnavailable):
                ocr.recognize(_page())
            self.assertLess(time.perf_counter() - started, 0.2)

    def test_page_error_keeps_the_child_for_the_next_page(self) -> None:
        with _child_script(REFUSE_EACH_PAGE, OCR_READY_TIMEOUT_S=10, OCR_PAGE_TIMEOUT_S=10):
            with self.assertRaises(RuntimeError):
                ocr.recognize(_page())
            with self.assertRaises(RuntimeError):
                ocr.recognize(_page())
            self.assertIsNotNone(ocr._child)
            self.assertIsNone(ocr._broken)


class AuditVerdictTests(unittest.TestCase):
    def test_page_without_any_text_is_not_approved(self) -> None:
        # Antes, zero palavras na origem dava cobertura 100% e veredito "ok".
        report = audit.compare([""], "Qualquer coisa escrita.")
        self.assertEqual(report["verdict"], "revisar")
        self.assertIn("nada foi comparado", report["reason"])

    def test_ocr_pages_need_a_look_not_an_approval(self) -> None:
        text = "Texto lido por OCR, com acentos: ação e São Paulo."
        report = audit.compare([text], text, ocr_pages=[1])
        self.assertEqual(report["verdict"], "conferir")
        self.assertEqual(report["ocr_pages"], [1])
        self.assertIsNone(report["reason"])

    def test_unread_scanned_page_is_flagged(self) -> None:
        report = audit.compare(["Texto de origem completo, com bastante palavra."], "Texto de origem completo, com bastante palavra.", unread_pages=[2])
        self.assertEqual(report["verdict"], "revisar")
        self.assertEqual(report["unread_pages"], [2])
        self.assertIn("sem leitura", report["reason"])

    def test_text_document_still_passes(self) -> None:
        text = "Procedimento de abertura de chamado, com número 42 e acentos ção."
        report = audit.compare([text], text)
        self.assertEqual(report["verdict"], "ok")
        self.assertIsNone(report["reason"])
        self.assertEqual(report["ocr_pages"], [])

    def test_bad_page_numbers_are_refused(self) -> None:
        with self.assertRaises(WorkerError):
            server.compare({"markdown": "x", "pages": ["x"], "ocr_pages": ["um"]}, no_progress)


if __name__ == "__main__":
    unittest.main()
