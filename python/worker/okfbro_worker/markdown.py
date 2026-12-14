"""Blocos de conteúdo e a escrita deles em Markdown (CommonMark + tabelas GFM)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

FIGURE_NOTE_PREFIX = "> **Descrição da figura"
FIGURE_PENDING = "PENDENTE: descreva o que a figura mostra e os textos importantes dela."


@dataclass
class Block:
    kind: str  # heading | paragraph | item | table | figure | note
    text: str = ""
    pages: list[int] = field(default_factory=list)
    level: int = 0
    ordered: bool = False
    marker: str = ""
    rows: list[list[str]] = field(default_factory=list)
    image: str = ""
    caption: str = ""
    # O texto já vem escapado (com links montados pelo conversor).
    raw: bool = False


_LEADING = re.compile(r"^(\s*)(#{1,6}\s|>|[-+*]\s|\d{1,9}[.)]\s)")


def escape_inline(text: str) -> str:
    """Escapa o que mudaria o sentido do texto em Markdown OKF."""
    text = text.replace("\\", "\\\\")
    text = text.replace("[^", "\\[^").replace("[[", "\\[\\[").replace("]]", "\\]\\]")
    text = re.sub(r"(?<!\\)\[([^\]]*)\]\(", r"\\[\1\\](", text)
    return text


def escape_literal(text: str) -> str:
    """Escapa barra invertida e colchetes de um pedaço de texto literal."""
    return text.replace("\\", "\\\\").replace("[", "\\[").replace("]", "\\]")


def escape_leading(text: str) -> str:
    return _LEADING.sub(lambda m: m.group(1) + "\\" + m.group(2), text, count=1)


def escape_paragraph(text: str) -> str:
    return escape_leading(escape_inline(text))


def _cell(text: str, raw: bool = False) -> str:
    return (text if raw else escape_inline(text)).replace("|", "\\|").replace("\n", " ").strip()


_SENTENCE_GAP = re.compile(r"(?<=[.!?…])\s+")
_ABBREVIATION = re.compile(
    r"^(?:[A-Za-zÀ-ÿ]|sr|sra|srs|dr|dra|drs|prof|profa|art|arts|inc|p|pp|pág|págs|fig|figs|cap|caps|n|nº|no|nos|"
    r"núm|ex|obs|av|tel|vol|vols|ed|cia|ltda|séc|aprox|min|máx|etc|e\.g|i\.e)\.$",
    re.IGNORECASE,
)


def split_sentences(text: str) -> list[str]:
    """Uma frase por linha, para o diff do PR mostrar frases em vez de parágrafos.

    Só quebra antes de letra maiúscula, então nenhuma linha nova começa com
    marcação de bloco. Uma quebra errada não muda o texto renderizado: no
    Markdown, uma quebra de linha simples dentro do parágrafo vira espaço.
    """
    out: list[str] = []
    start = 0
    for match in _SENTENCE_GAP.finditer(text):
        following = text[match.end() : match.end() + 2]
        first = following[1:2] if following[:1] in "\"'(«“" else following[:1]
        previous_word = text[start : match.start()].rsplit(" ", 1)[-1]
        if first.isupper() and not _ABBREVIATION.match(previous_word):
            out.append(text[start : match.start()])
            start = match.end()
    out.append(text[start:])
    return [line for line in out if line]


def render_block(block: Block) -> list[str]:
    inline = (lambda text: text) if block.raw else escape_inline
    if block.kind == "heading":
        return [f"{'#' * max(1, min(block.level, 6))} {inline(block.text)}"]
    if block.kind == "item":
        marker = block.marker if block.ordered and block.marker else "-"
        indent = "  " * max(0, block.level)
        first, *rest = split_sentences(inline(block.text)) or [""]
        hanging = indent + " " * (len(marker) + 1)
        return [f"{indent}{marker} {first}"] + [f"{hanging}{line}" for line in rest]
    if block.kind == "table":
        if not block.rows:
            return []
        width = max(len(row) for row in block.rows)
        rows = [row + [""] * (width - len(row)) for row in block.rows]
        lines = ["| " + " | ".join(_cell(cell, block.raw) for cell in rows[0]) + " |", "|" + " --- |" * width]
        lines += ["| " + " | ".join(_cell(cell, block.raw) for cell in row) + " |" for row in rows[1:]]
        return lines
    if block.kind == "figure":
        where = f" (página {block.pages[0]})" if block.pages else ""
        alt = block.caption or f"Figura{where}"
        return [f"![{escape_inline(alt)}]({block.image})", "", f"{FIGURE_NOTE_PREFIX}{where}:** {FIGURE_PENDING}"]
    if block.kind == "note":
        return [f"> {line}" for line in split_sentences(inline(block.text))]
    return split_sentences(escape_leading(block.text) if block.raw else escape_paragraph(block.text))


def render(blocks: list[Block]) -> tuple[str, list[dict]]:
    """Markdown e mapa de origem: para cada bloco, as linhas no Markdown e as páginas de onde veio."""
    lines: list[str] = []
    sourcemap: list[dict] = []
    previous = None
    for block in blocks:
        rendered = render_block(block)
        if not rendered:
            continue
        if lines and not (block.kind == "item" and previous == "item"):
            lines.append("")
        start = len(lines) + 1
        lines.extend(rendered)
        sourcemap.append({"lines": [start, len(lines)], "pages": block.pages, "kind": block.kind})
        previous = block.kind
    return ("\n".join(lines) + "\n") if lines else "", sourcemap
