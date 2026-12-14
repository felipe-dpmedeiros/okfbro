"""OCR de páginas digitalizadas: leitura com acentos, aviso, desligar e a auditoria."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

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

    def test_rendered_page_owns_its_pixels(self) -> None:
        # O bitmap do pdfium é liberado ao fechar. Se a imagem do OCR fosse só uma vista sobre
        # ele, o reconhecimento leria memória liberada (no Windows, isso derruba o processo).
        doc = pdf.open_pdf(str(SCANNED))
        try:
            page = doc[0]
            try:
                image = ocr.render(page)
            finally:
                page.close()
        finally:
            doc.close()
        self.assertTrue(image.flags["OWNDATA"])
        self.assertEqual(image.shape[2], 3)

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
