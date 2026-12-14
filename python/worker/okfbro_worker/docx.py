"""Word (.docx) para Markdown só com a biblioteca padrão.

Lê `word/document.xml`, os estilos (para achar títulos mesmo em Word em
português, onde o id do estilo é "Ttulo1"), as listas, as tabelas, os links
e as imagens. Texto apagado com controle de alterações fica de fora.
"""

from __future__ import annotations

import posixpath
import zipfile
from pathlib import Path
from typing import Any, Callable
from xml.etree import ElementTree

from .errors import WorkerError, invalid_params
from .markdown import Block, escape_literal, render
from .pdf import checked_path, sha256_file

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
MAX_XML = 64 * 1024 * 1024
MAX_IMAGE = 50 * 1024 * 1024

Progress = Callable[[int, int, str], None]


def _read(archive: zipfile.ZipFile, name: str, limit: int = MAX_XML) -> bytes | None:
    try:
        info = archive.getinfo(name)
    except KeyError:
        return None
    if info.file_size > limit:
        raise WorkerError("too_large", f"{name} passa do limite de {limit // (1024 * 1024)} MB")
    return archive.read(info)


def _xml(archive: zipfile.ZipFile, name: str) -> ElementTree.Element | None:
    data = _read(archive, name)
    if data is None:
        return None
    if b"<!DOCTYPE" in data[:4096] or b"<!ENTITY" in data[:4096]:
        raise WorkerError("unsafe_xml", f"{name} declara DTD ou entidades; o arquivo foi recusado")
    return ElementTree.fromstring(data)


def _styles(archive: zipfile.ZipFile) -> dict[str, str]:
    root = _xml(archive, "word/styles.xml")
    names: dict[str, str] = {}
    if root is None:
        return names
    for style in root.iter(f"{W}style"):
        style_id = style.get(f"{W}styleId")
        name = style.find(f"{W}name")
        if style_id and name is not None:
            names[style_id] = (name.get(f"{W}val") or "").lower()
    return names


def _relationships(archive: zipfile.ZipFile) -> dict[str, tuple[str, bool]]:
    root = _xml(archive, "word/_rels/document.xml.rels")
    out: dict[str, tuple[str, bool]] = {}
    if root is None:
        return out
    for rel in root.iter(f"{REL}Relationship"):
        rid = rel.get("Id")
        if rid:
            out[rid] = (rel.get("Target") or "", rel.get("TargetMode") == "External")
    return out


def _numbering(archive: zipfile.ZipFile) -> dict[str, dict[str, str]]:
    root = _xml(archive, "word/numbering.xml")
    if root is None:
        return {}
    abstract: dict[str, dict[str, str]] = {}
    for item in root.iter(f"{W}abstractNum"):
        levels = {}
        for level in item.iter(f"{W}lvl"):
            fmt = level.find(f"{W}numFmt")
            levels[level.get(f"{W}ilvl") or "0"] = fmt.get(f"{W}val") if fmt is not None else "bullet"
        abstract[item.get(f"{W}abstractNumId") or ""] = levels
    out = {}
    for num in root.iter(f"{W}num"):
        ref = num.find(f"{W}abstractNumId")
        if ref is not None:
            out[num.get(f"{W}numId") or ""] = abstract.get(ref.get(f"{W}val") or "", {})
    return out


class _Reader:
    def __init__(self, archive: zipfile.ZipFile, asset_dir: Path | None, prefix: str, links: bool = True) -> None:
        self.archive = archive
        self.links = links
        self.asset_dir = asset_dir
        self.prefix = prefix
        self.styles = _styles(archive)
        self.rels = _relationships(archive)
        self.numbering = _numbering(archive)
        self.figures: list[dict] = []
        self.pending_figures: list[Block] = []
        self.counters: dict[tuple[str, str], int] = {}
        self.titles: list[Block] = []

    def text(self, node: ElementTree.Element) -> str:
        parts: list[str] = []
        for child in node:
            tag = child.tag
            if tag in (f"{W}del", f"{W}delText", f"{W}instrText"):
                continue
            if tag == f"{W}t":
                parts.append(escape_literal(child.text or "") if self.links else (child.text or ""))
            elif tag in (f"{W}tab", f"{W}br", f"{W}cr"):
                parts.append(" ")
            elif tag == f"{W}hyperlink":
                label = self.text(child)
                target, external = self.rels.get(child.get(f"{R}id") or "", ("", False))
                linked = self.links and external and target and label.strip()
                parts.append(f"[{label}]({target})" if linked else label)
            elif tag == f"{W}drawing" or tag.endswith("}pict"):
                self.figure(child)
            else:
                parts.append(self.text(child))
        return "".join(parts)

    def figure(self, node: ElementTree.Element) -> None:
        for blip in node.iter(f"{A}blip"):
            rid = blip.get(f"{R}embed")
            target, external = self.rels.get(rid or "", ("", True))
            if external or not target:
                continue
            name = posixpath.normpath(posixpath.join("word", target))
            number = len(self.figures) + 1
            extension = Path(name).suffix.lower() or ".bin"
            file_name = f"fig{number:02d}{extension}"
            if self.asset_dir is not None:
                data = _read(self.archive, name, MAX_IMAGE)
                if data is None:
                    continue
                self.asset_dir.mkdir(parents=True, exist_ok=True)
                (self.asset_dir / file_name).write_bytes(data)
            self.figures.append({"file": file_name, "page": None})
            self.pending_figures.append(Block("figure", image=f"{self.prefix}{file_name}", caption=f"Figura {number}"))

    def paragraph(self, node: ElementTree.Element) -> Block | None:
        props = node.find(f"{W}pPr")
        style_id = ""
        numbering = None
        if props is not None:
            style = props.find(f"{W}pStyle")
            style_id = style.get(f"{W}val") or "" if style is not None else ""
            numbering = props.find(f"{W}numPr")
        text = " ".join(self.text(node).split())
        if not text:
            return None
        name = self.styles.get(style_id, style_id.lower())
        if name == "title":
            block = Block("heading", text, level=1, raw=True)
            self.titles.append(block)
            return block
        if name.startswith("heading "):
            try:
                return Block("heading", text, level=max(1, min(int(name.split()[1]), 6)), raw=True)
            except ValueError:
                pass
        if numbering is not None:
            level_node = numbering.find(f"{W}ilvl")
            num_node = numbering.find(f"{W}numId")
            level = level_node.get(f"{W}val") if level_node is not None else "0"
            num_id = num_node.get(f"{W}val") if num_node is not None else ""
            fmt = self.numbering.get(num_id or "", {}).get(level or "0", "bullet")
            depth = int(level or "0")
            if fmt in ("bullet", "none"):
                return Block("item", text, level=depth, raw=True)
            key = (num_id or "", level or "0")
            self.counters[key] = self.counters.get(key, 0) + 1
            return Block("item", text, level=depth, ordered=True, marker=f"{self.counters[key]}.", raw=True)
        return Block("paragraph", text, raw=True)

    def table(self, node: ElementTree.Element) -> Block:
        rows = []
        for row in node.iter(f"{W}tr"):
            cells = []
            for cell in row.findall(f"{W}tc"):
                cells.append(" ".join(" ".join(self.text(p).split()) for p in cell.iter(f"{W}p")).strip())
            rows.append(cells)
        return Block("table", rows=rows, raw=True)


def _open(path: Path) -> zipfile.ZipFile:
    try:
        return zipfile.ZipFile(path)
    except zipfile.BadZipFile as exc:
        raise WorkerError("not_docx", "o arquivo não é um .docx válido") from exc


def convert(params: dict, progress: Progress) -> dict:
    path = checked_path(params.get("path"))
    asset_dir_value = params.get("asset_dir")
    asset_dir = Path(asset_dir_value) if isinstance(asset_dir_value, str) and asset_dir_value else None
    if asset_dir is not None and not asset_dir.is_absolute():
        raise invalid_params("asset_dir precisa ser absoluto")
    prefix = params.get("asset_prefix") or ""
    if prefix and not prefix.endswith("/"):
        prefix += "/"
    with _open(path) as archive:
        reader = _Reader(archive, asset_dir, prefix)
        document = _xml(archive, "word/document.xml")
        if document is None:
            raise WorkerError("not_docx", "o arquivo não tem word/document.xml")
        body = document.find(f"{W}body")
        blocks: list[Block] = []
        children = list(body) if body is not None else []
        for index, child in enumerate(children, start=1):
            if child.tag == f"{W}p":
                block = reader.paragraph(child)
                if block:
                    blocks.append(block)
            elif child.tag == f"{W}tbl":
                blocks.append(reader.table(child))
            blocks.extend(reader.pending_figures)
            reader.pending_figures = []
            progress(index, len(children), "lendo o documento")
        core = _xml(archive, "docProps/core.xml")
        title = None
        modified = None
        if core is not None:
            for element in core.iter():
                if element.tag.endswith("}title") and (element.text or "").strip():
                    title = element.text.strip()
                if element.tag.endswith("}modified") and element.text:
                    modified = element.text.strip()[:10]
    if reader.titles:
        # Com o estilo Título no topo, os títulos de seção descem um nível.
        for block in blocks:
            if block.kind == "heading" and all(block is not title for title in reader.titles):
                block.level = min(block.level + 1, 6)
    markdown, sourcemap = render(blocks)
    first_heading = next((block.text for block in blocks if block.kind == "heading"), None)
    warnings = []
    if reader.figures and asset_dir is None:
        warnings.append({"kind": "figures_skipped", "message": "o documento tem figuras, mas asset_dir não foi informado"})
    return {
        "engine": "docx",
        "markdown": markdown,
        "sourcemap": sourcemap,
        "figures": reader.figures,
        "warnings": warnings,
        "removed_lines": [],
        "title": title or first_heading or path.stem,
        "document_date": modified,
        "sha256": sha256_file(path),
        "pages": None,
        "stats": {
            "headings": sum(1 for b in blocks if b.kind == "heading"),
            "paragraphs": sum(1 for b in blocks if b.kind == "paragraph"),
            "items": sum(1 for b in blocks if b.kind == "item"),
            "tables": sum(1 for b in blocks if b.kind == "table"),
            "figures": len(reader.figures),
        },
    }


def plain_text(path_value: Any) -> list[str]:
    """Texto do documento (sem o que foi apagado), como uma "página" só, para a auditoria."""
    path = checked_path(path_value)
    with _open(path) as archive:
        document = _xml(archive, "word/document.xml")
        if document is None:
            raise WorkerError("not_docx", "o arquivo não tem word/document.xml")
        reader = _Reader(archive, None, "", links=False)
        lines = [" ".join(reader.text(p).split()) for p in document.iter(f"{W}p")]
    return ["\n".join(line for line in lines if line)]
