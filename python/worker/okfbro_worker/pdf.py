"""PDF com pypdfium2: inspeção, texto por página e conversão básica para Markdown.

A conversão básica não usa modelos: lê o tamanho e o peso da fonte de cada
caractere para achar títulos, junta linhas em parágrafos pelo espaçamento,
reconhece listas, tira cabeçalhos e rodapés que se repetem e salva figuras
como PNG. Páginas digitalizadas (só imagem) são lidas por OCR, com o RapidOCR.
Tabelas complexas ficam para o motor avançado (Docling).
"""

from __future__ import annotations

import base64
import ctypes
import hashlib
import math
import re
import statistics
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable

import pypdfium2 as pdfium
import pypdfium2.raw as raw

from . import ocr
from .errors import WorkerError, invalid_params
from .markdown import Block, render
from .png import encode_png

Progress = Callable[[int, int, str], None]

PDF_DATE = re.compile(r"^D:(\d{4})(\d{2})?(\d{2})?")
BULLET = re.compile(r"^([•●▪◦‣∙·*\-–—])\s+(.+)$")
ORDERED = re.compile(r"^(\d{1,3}|[a-z])([.)])\s+(.+)$")
SENTENCE_END = (".", "!", "?", ":", ";")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return f"sha256:{digest.hexdigest()}"


def parse_pdf_date(value: str | None) -> str | None:
    """`D:20261130120000-03'00'` vira `2026-11-30`."""
    if not value:
        return None
    match = PDF_DATE.match(value.strip())
    if not match:
        return None
    year, month, day = match.group(1), match.group(2) or "01", match.group(3) or "01"
    if not (1 <= int(month) <= 12 and 1 <= int(day) <= 31):
        return None
    return f"{year}-{month}-{day}"


def checked_path(value: Any) -> Path:
    if not isinstance(value, str) or not value:
        raise invalid_params("path é obrigatório")
    path = Path(value)
    if not path.is_absolute():
        raise invalid_params("path precisa ser absoluto")
    if not path.is_file():
        raise WorkerError("file_not_found", f"arquivo não encontrado: {value}")
    return path


def open_pdf(path: Path, password: str | None = None) -> pdfium.PdfDocument:
    try:
        return pdfium.PdfDocument(str(path), password=password)
    except pdfium.PdfiumError as exc:
        message = str(exc)
        if "password" in message.lower():
            raise WorkerError("encrypted", "o PDF é protegido por senha") from exc
        raise WorkerError("not_pdf", f"não foi possível abrir o PDF: {message}") from exc


def _images(page: pdfium.PdfPage) -> list[tuple[float, float, float, float]]:
    boxes = []
    for obj in page.get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE]):
        left, bottom, right, top = obj.get_bounds()
        boxes.append((left, bottom, right, top))
    return boxes


def inspect(path_value: Any) -> dict:
    path = checked_path(path_value)
    doc = open_pdf(path)
    try:
        metadata = {key: value for key, value in doc.get_metadata_dict(skip_empty=True).items()}
        pages = []
        for index in range(len(doc)):
            page = doc[index]
            textpage = page.get_textpage()
            text = textpage.get_text_range()
            textpage.close()
            pages.append({
                "page": index + 1,
                "width": round(page.get_width(), 2),
                "height": round(page.get_height(), 2),
                "chars": len(text.strip()),
                "has_text": bool(text.strip()),
                "images": len(_images(page)),
            })
            page.close()
        toc = []
        for item in doc.get_toc():
            dest = item.get_dest()
            target = dest.get_index() if dest is not None else None
            toc.append({
                "title": item.get_title(),
                "level": getattr(item, "level", 0) + 1,
                "page": target + 1 if isinstance(target, int) and target >= 0 else None,
            })
        return {
            "path": str(path),
            "sha256": sha256_file(path),
            "bytes": path.stat().st_size,
            "pages": len(pages),
            "page_info": pages,
            "metadata": metadata,
            "document_date": parse_pdf_date(metadata.get("ModDate")) or parse_pdf_date(metadata.get("CreationDate")),
            "title": (metadata.get("Title") or "").strip() or None,
            "toc": toc,
            "tagged": bool(doc.is_tagged()),
            "pages_without_text": [p["page"] for p in pages if not p["has_text"]],
        }
    finally:
        doc.close()


def page_texts(path_value: Any) -> list[str]:
    """Texto de cada página, na ordem do PDF. É a referência da auditoria."""
    path = checked_path(path_value)
    doc = open_pdf(path)
    try:
        out = []
        for index in range(len(doc)):
            page = doc[index]
            textpage = page.get_textpage()
            out.append(textpage.get_text_range())
            textpage.close()
            page.close()
        return out
    finally:
        doc.close()


def render_page(params: dict) -> dict:
    """Uma página como PNG em base64, para mostrar ao lado do Markdown."""
    path = checked_path(params.get("path"))
    number = params.get("page")
    scale = params.get("scale", 1.5)
    if not isinstance(number, int) or isinstance(number, bool) or number < 1:
        raise invalid_params("page é um número a partir de 1")
    if not isinstance(scale, (int, float)) or isinstance(scale, bool) or not 0.25 <= scale <= 4:
        raise invalid_params("scale vai de 0.25 a 4")
    doc = open_pdf(path)
    try:
        if number > len(doc):
            raise invalid_params(f"o PDF tem {len(doc)} páginas")
        page = doc[number - 1]
        try:
            bitmap = page.render(scale=scale, rev_byteorder=True, force_bitmap_format=raw.FPDFBitmap_BGR)
            try:
                png = encode_png(bitmap.width, bitmap.height, bytes(bitmap.buffer), bitmap.stride, 3)
                return {"page": number, "width": bitmap.width, "height": bitmap.height, "png_base64": base64.b64encode(png).decode("ascii")}
            finally:
                bitmap.close()
        finally:
            page.close()
    finally:
        doc.close()


@dataclass
class Line:
    page: int
    text: str
    size: float
    bold: bool
    left: float
    bottom: float
    top: float
    soft_hyphen: bool
    # Linha curta de OCR (título, fim de parágrafo): a próxima linha começa outro parágrafo.
    short: bool = False


def _lines(page: pdfium.PdfPage, number: int) -> list[Line]:
    textpage = page.get_textpage()
    handle = textpage.raw
    lines: list[Line] = []
    chars: list[str] = []
    sizes: list[float] = []
    weights: list[int] = []
    boxes: list[tuple[float, float, float, float]] = []
    soft = False
    first = -1
    name_buffer = ctypes.create_string_buffer(256)
    flags = ctypes.c_int()

    def bold_font(index: int) -> bool:
        if index < 0:
            return False
        length = raw.FPDFText_GetFontInfo(handle, index, name_buffer, len(name_buffer), ctypes.byref(flags))
        name = name_buffer.raw[: max(0, min(length, len(name_buffer)) - 1)].decode("latin-1", "replace").lower()
        return any(word in name for word in ("bold", "black", "heavy", "semibold", "demi")) or bool(flags.value & 0x40000)

    def flush() -> None:
        nonlocal chars, sizes, weights, boxes, soft, first
        text = re.sub(r"\s+", " ", "".join(chars)).strip()
        if text and sizes:
            size = round(statistics.median(sizes) * 2) / 2
            bold = sum(1 for w in weights if w >= 600) > 0.6 * len(weights) or bold_font(first)
            lines.append(Line(
                page=number,
                text=text,
                size=size,
                bold=bold,
                left=min(b[0] for b in boxes),
                bottom=min(b[1] for b in boxes),
                top=max(b[3] for b in boxes),
                soft_hyphen=soft,
            ))
        chars, sizes, weights, boxes, soft, first = [], [], [], [], False, -1

    try:
        for index in range(textpage.count_chars()):
            code = raw.FPDFText_GetUnicode(handle, index)
            char = chr(code) if 0 < code < 0x110000 else ""
            if char == "\n":
                flush()
                continue
            if char in ("\r", "") or (ord(char) < 0x20 and char != "\t"):
                continue
            if raw.FPDFText_IsHyphen(handle, index) == 1 or char == "­":
                soft = True
                continue
            chars.append(" " if char == "\t" else char)
            if not char.isspace():
                soft = False
                if first < 0:
                    first = index
                sizes.append(raw.FPDFText_GetFontSize(handle, index))
                weights.append(raw.FPDFText_GetFontWeight(handle, index))
                boxes.append(textpage.get_charbox(index, loose=True))
        flush()
    finally:
        textpage.close()
    return lines


def _running_key(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"\d+", "#", text.lower())).strip()


def _running_lines(pages: list[list[Line]], heights: list[float]) -> set[str]:
    """Cabeçalhos e rodapés: textos nas margens que se repetem em metade das páginas ou mais."""
    if len(pages) < 3:
        return set()
    counter: Counter[str] = Counter()
    for lines, height in zip(pages, heights):
        seen = set()
        for line in lines:
            if line.top >= height * 0.9 or line.bottom <= height * 0.1:
                key = _running_key(line.text)
                if key and key not in seen:
                    seen.add(key)
                    counter[key] += 1
    needed = max(3, math.ceil(len(pages) * 0.5))
    return {key for key, count in counter.items() if count >= needed}


def _join(previous: str, line: Line, previous_soft: bool) -> str:
    if previous_soft:
        return previous + line.text
    return f"{previous} {line.text}"


def _render_figure(page: pdfium.PdfPage, box: tuple[float, float, float, float], target: Path) -> tuple[int, int]:
    width, height = page.get_width(), page.get_height()
    left, bottom, right, top = box
    crop = (max(0.0, left), max(0.0, bottom), max(0.0, width - right), max(0.0, height - top))
    bitmap = page.render(scale=2, crop=crop, rev_byteorder=True, force_bitmap_format=raw.FPDFBitmap_BGR)
    try:
        data = bytes(bitmap.buffer)
        target.write_bytes(encode_png(bitmap.width, bitmap.height, data, bitmap.stride, 3))
        return bitmap.width, bitmap.height
    finally:
        bitmap.close()


def _font_size(item: ocr.Line) -> float:
    """Altura da linha lida, em pontos, dividida por 1,2: um tamanho de fonte aproximado."""
    height_pt = (item.y1 - item.y0) / (ocr.OCR_DPI / 72)
    return max(1.0, round(height_pt / 1.2 * 2) / 2)


def _reading_order(lines: list[Line]) -> list[Line]:
    """De cima para baixo; na mesma altura, da esquerda para a direita."""
    if len(lines) < 2:
        return lines
    median_height = statistics.median(line.top - line.bottom for line in lines) or 1.0
    rows: list[list[Line]] = []
    for line in sorted(lines, key=lambda item: -(item.top + item.bottom) / 2):
        center = (line.top + line.bottom) / 2
        if rows:
            first = rows[-1][0]
            if abs((first.top + first.bottom) / 2 - center) < 0.5 * median_height:
                rows[-1].append(line)
                continue
        rows.append([line])
    return [line for row in rows for line in sorted(row, key=lambda item: item.left)]


def _ocr_lines(page: pdfium.PdfPage, number: int) -> tuple[list[Line], list[ocr.Line]]:
    """Lê a página digitalizada e devolve as linhas no formato do conversor, em pontos do PDF."""
    recognized = ocr.recognize(ocr.render(page))
    scale = ocr.OCR_DPI / 72
    height = page.get_height()
    widths = [(item.x1 - item.x0) / scale for item in recognized]
    typical = statistics.median(widths) if len(widths) >= 4 else 0.0
    lines = [
        Line(
            page=number,
            text=item.text,
            size=_font_size(item),
            bold=False,
            left=item.x0 / scale,
            bottom=height - item.y1 / scale,
            top=height - item.y0 / scale,
            soft_hyphen=False,
            short=bool(typical) and width < 0.7 * typical,
        )
        for item, width in zip(recognized, widths)
    ]
    return _reading_order(lines), recognized


def convert(params: dict, progress: Progress) -> dict:
    """Converte um PDF para Markdown com o motor básico."""
    path = checked_path(params.get("path"))
    asset_dir_value = params.get("asset_dir")
    asset_dir = Path(asset_dir_value) if isinstance(asset_dir_value, str) and asset_dir_value else None
    if asset_dir is not None and not asset_dir.is_absolute():
        raise invalid_params("asset_dir precisa ser absoluto")
    prefix = params.get("asset_prefix") or ""
    if prefix and not prefix.endswith("/"):
        prefix += "/"

    doc = open_pdf(path)
    warnings: list[dict] = []
    figures: list[dict] = []
    ocr_on = params.get("ocr", True) is not False
    ocr_read: dict[int, tuple[list[Line], list[ocr.Line]]] = {}
    try:
        total = len(doc)
        page_lines: list[list[Line]] = []
        heights: list[float] = []
        figure_boxes: list[list[tuple[float, float, float, float]]] = []
        for index in range(total):
            page = doc[index]
            lines = _lines(page, index + 1)
            area = page.get_width() * page.get_height()
            boxes = [
                box for box in _images(page)
                if (box[2] - box[0]) * (box[3] - box[1]) >= 0.02 * area and min(box[2] - box[0], box[3] - box[1]) >= 40
            ]
            if not lines and boxes and ocr_on:
                # Página digitalizada: o texto da imagem é lido por OCR. Se o OCR não achar
                # nada, a página segue como figura, com aviso.
                try:
                    read, recognized = _ocr_lines(page, index + 1)
                except ocr.OcrUnavailable as exc:
                    ocr_on = False
                    warnings.append({"kind": "ocr_unavailable", "message": str(exc)})
                except Exception as exc:  # noqa: BLE001 - o OCR é auxiliar: a conversão segue sem ele
                    warnings.append({"kind": "ocr_failed", "page": index + 1, "message": f"o OCR falhou na página {index + 1}: {exc}"})
                else:
                    if read:
                        lines = read
                        boxes = []
                        ocr_read[index + 1] = (read, recognized)
            page_lines.append(lines)
            heights.append(page.get_height())
            figure_boxes.append(boxes)
            page.close()
            progress(index + 1, total * 2, f"lendo a página {index + 1}")

        running = _running_lines(page_lines, heights)
        removed: list[str] = []
        all_sizes = [line.size for lines in page_lines for line in lines for _ in range(len(line.text))]
        body = statistics.median(all_sizes) if all_sizes else 10.0
        heading_sizes = sorted({line.size for lines in page_lines for line in lines if line.size >= body * 1.18}, reverse=True)
        level_of = {size: min(index + 1, 3) for index, size in enumerate(heading_sizes)}
        bold_level = min(len(heading_sizes) + 1, 4)

        blocks: list[Block] = []
        figure_count = 0
        for index, lines in enumerate(page_lines):
            number = index + 1
            kept = []
            for line in lines:
                if _running_key(line.text) in running and (line.top >= heights[index] * 0.9 or line.bottom <= heights[index] * 0.1):
                    removed.append(line.text)
                else:
                    kept.append(line)

            boxes = sorted(figure_boxes[index], key=lambda box: -box[3])
            if not kept and figure_boxes[index]:
                boxes = [(0.0, 0.0, 0.0, 0.0)]  # página digitalizada: a página inteira vira figura
                warnings.append({"kind": "ocr_needed", "page": number, "message": f"a página {number} é imagem sem texto lido: entrou como figura"})
            elif not kept:
                warnings.append({"kind": "empty_page", "page": number, "message": f"a página {number} está vazia"})

            # Espaço normal entre linhas de um mesmo parágrafo: linhas seguidas do mesmo tamanho, bem próximas.
            gaps = [
                prev.bottom - line.top
                for prev, line in zip(kept, kept[1:])
                if prev.size == line.size and 0 <= prev.bottom - line.top < 0.8 * line.size
            ]
            usual_gap = statistics.median(gaps) if gaps else 0.15 * body
            previous: Line | None = None
            page_start = len(blocks)
            for line in kept:
                while boxes and boxes[0][3] >= line.top and asset_dir is not None:
                    figure_count += 1
                    blocks.append(_figure_block(doc, index, boxes.pop(0), number, figure_count, asset_dir, prefix, figures))
                    previous = None
                heading_level = level_of.get(line.size, 0)
                if not heading_level and line.bold and len(line.text) <= 80 and not line.text.endswith(SENTENCE_END):
                    heading_level = bold_level
                bullet = BULLET.match(line.text)
                ordered = ORDERED.match(line.text)
                gap = (previous.bottom - line.top) if previous else 0.0
                new_paragraph = previous is None or gap > usual_gap + 0.45 * line.size or line.left > previous.left + 12 or previous.short
                current = blocks[-1] if len(blocks) > page_start else None

                if heading_level and len(line.text) <= 120:
                    if current and current.kind == "heading" and current.level == heading_level and previous and not new_paragraph:
                        current.text = f"{current.text} {line.text}"
                    else:
                        blocks.append(Block("heading", line.text, [number], level=heading_level))
                elif bullet:
                    blocks.append(Block("item", bullet.group(2), [number]))
                elif ordered and ordered.group(1).isdigit():
                    blocks.append(Block("item", ordered.group(3), [number], ordered=True, marker=f"{ordered.group(1)}{ordered.group(2)}"))
                elif ordered:
                    # CommonMark só numera com algarismos: "a)" fica no texto de um item comum.
                    blocks.append(Block("item", f"{ordered.group(1)}) {ordered.group(3)}", [number]))
                elif current and current.kind in ("paragraph", "item") and not new_paragraph:
                    current.text = _join(current.text, line, previous.soft_hyphen if previous else False)
                elif (
                    not current and blocks and blocks[-1].kind == "paragraph"
                    and not blocks[-1].text.endswith(SENTENCE_END) and line.text[:1].islower()
                ):
                    # Parágrafo que continua da página anterior.
                    blocks[-1].text = f"{blocks[-1].text} {line.text}"
                    blocks[-1].pages.append(number)
                    page_start = len(blocks) - 1
                else:
                    blocks.append(Block("paragraph", line.text, [number]))
                previous = line
            while boxes and asset_dir is not None:
                figure_count += 1
                blocks.append(_figure_block(doc, index, boxes.pop(0), number, figure_count, asset_dir, prefix, figures))
            progress(total + number, total * 2, f"montando a página {number}")

        ocr_report = None
        if ocr_read:
            pages_report = []
            for number, (read, recognized) in sorted(ocr_read.items()):
                confidence = statistics.fmean(item.score for item in recognized)
                pages_report.append({
                    "page": number,
                    "lines": len(read),
                    "confidence": round(confidence, 4),
                    "text": "\n".join(line.text for line in read),
                })
            mean = statistics.fmean(page["confidence"] for page in pages_report)
            warnings.append({
                "kind": "ocr_done",
                "pages": [page["page"] for page in pages_report],
                "message": f"{len(pages_report)} página(s) lida(s) por OCR, com confiança média de {mean:.0%}: confira o texto com a imagem da página",
            })
            ocr_report = {
                "engine": "rapidocr",
                "version": ocr.version(),
                "model": ocr.MODEL,
                "language": ocr.LANGUAGE,
                "dpi": ocr.OCR_DPI,
                "pages": pages_report,
            }
        if removed:
            warnings.append({"kind": "running_removed", "message": f"{len(removed)} linhas de cabeçalho e rodapé removidas", "lines": sorted(set(removed))})
        if any(figure_boxes) and asset_dir is None:
            warnings.append({"kind": "figures_skipped", "message": "o PDF tem figuras, mas asset_dir não foi informado"})

        markdown, sourcemap = render(blocks)
        metadata = doc.get_metadata_dict(skip_empty=True)
        first_heading = next((block.text for block in blocks if block.kind == "heading"), None)
        return {
            "engine": "basic",
            "markdown": markdown,
            "sourcemap": sourcemap,
            "figures": figures,
            "warnings": warnings,
            "removed_lines": removed,
            "ocr": ocr_report,
            "title": (metadata.get("Title") or "").strip() or first_heading or path.stem,
            "document_date": parse_pdf_date(metadata.get("ModDate")) or parse_pdf_date(metadata.get("CreationDate")),
            "sha256": sha256_file(path),
            "pages": total,
            "stats": {
                "body_font_size": body,
                "headings": sum(1 for b in blocks if b.kind == "heading"),
                "paragraphs": sum(1 for b in blocks if b.kind == "paragraph"),
                "items": sum(1 for b in blocks if b.kind == "item"),
                "figures": len(figures),
                "ocr_pages": len(ocr_read),
            },
        }
    finally:
        doc.close()


def _figure_block(doc, index: int, box, number: int, count: int, asset_dir: Path, prefix: str, figures: list[dict]) -> Block:
    asset_dir.mkdir(parents=True, exist_ok=True)
    page_figures = sum(1 for figure in figures if figure["page"] == number) + 1
    name = f"p{number:02d}-fig{page_figures}.png" if box != (0.0, 0.0, 0.0, 0.0) else f"p{number:02d}-pagina.png"
    page = doc[index]
    try:
        if box == (0.0, 0.0, 0.0, 0.0):
            box = (0.0, 0.0, page.get_width(), page.get_height())
        width, height = _render_figure(page, box, asset_dir / name)
    finally:
        page.close()
    figures.append({"file": name, "page": number, "width": width, "height": height})
    return Block("figure", pages=[number], image=f"{prefix}{name}", caption=f"Figura {page_figures} da página {number}")
