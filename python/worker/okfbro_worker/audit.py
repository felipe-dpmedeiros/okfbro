"""Auditoria de uma conversão: compara o texto do documento original com o Markdown.

A referência é o texto extraído de forma determinística (pypdfium2 para PDF,
o XML do Word para .docx). Nenhum modelo participa. O relatório diz:

- cobertura: quanto do texto original está no Markdown;
- texto inventado: quanto do Markdown não existe no original;
- trechos ausentes (com a página) e trechos inventados (com a linha);
- números que aparecem no Markdown e não no original, e vice-versa.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from typing import Iterable

from .markdown import FIGURE_NOTE_PREFIX

WORD = re.compile(r"\w+", re.UNICODE)
NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
MD_IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
MD_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
MD_FOOTNOTE = re.compile(r"\[\^[^\]\s]+\]:?")
HTML_COMMENT = re.compile(r"<!--.*?-->", re.S)
FENCE = re.compile(r"^\s*(```|~~~)")
TABLE_RULE = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$")
LEADING_MARKS = re.compile(r"^\s*(#{1,6}\s+|>\s*|[-+*]\s+)+")

DEFAULT_THRESHOLDS = {"coverage": 0.97, "invented": 0.03}
SHINGLE = 3
MIN_MISSING_RUN = 8
MIN_INVENTED_RUN = 6
MAX_SPANS = 50


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).replace("­", "").replace("￾", "")
    return text.lower()


def words(text: str) -> list[str]:
    return WORD.findall(normalize(text))


def numbers(text: str) -> Counter[str]:
    return Counter(re.sub(r"[.,]", "", n) for n in NUMBER.findall(normalize(text)))


def markdown_lines(markdown: str) -> list[tuple[int, str]]:
    """Linhas de conteúdo do Markdown, sem a marcação e sem o que o OKFBro acrescentou."""
    text = HTML_COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), markdown)
    lines = text.split("\n")
    start = 0
    if lines and lines[0].strip() == "---":
        for index in range(1, len(lines)):
            if lines[index].strip() == "---":
                start = index + 1
                break
    out = []
    for number, line in enumerate(lines[start:], start=start + 1):
        if FENCE.match(line) or TABLE_RULE.match(line) or line.lstrip().startswith(FIGURE_NOTE_PREFIX):
            continue
        line = MD_IMAGE.sub(" ", line)
        line = MD_LINK.sub(r"\1", line)
        line = MD_FOOTNOTE.sub(" ", line)
        line = LEADING_MARKS.sub("", line)
        line = line.replace("\\", "").replace("|", " ")
        line = re.sub(r"[*_`~]", " ", line)
        if line.strip():
            out.append((number, line))
    return out


def _shingles(tokens: list[str]) -> set[tuple[str, ...]]:
    return {tuple(tokens[i : i + SHINGLE]) for i in range(len(tokens) - SHINGLE + 1)}


def _covered(tokens: list[str], known: set[tuple[str, ...]]) -> list[bool]:
    covered = [False] * len(tokens)
    if len(tokens) < SHINGLE:
        return [True] * len(tokens)
    for i in range(len(tokens) - SHINGLE + 1):
        if tuple(tokens[i : i + SHINGLE]) in known:
            for j in range(i, i + SHINGLE):
                covered[j] = True
    return covered


def _runs(flags: list[bool], minimum: int) -> Iterable[tuple[int, int]]:
    start = None
    for index, ok in enumerate(flags + [True]):
        if not ok and start is None:
            start = index
        elif ok and start is not None:
            if index - start >= minimum:
                yield start, index
            start = None


def _drop_lines(page: str, ignore: set[str]) -> str:
    if not ignore:
        return page
    kept = [line for line in re.split(r"\r\n|\n|\r", page) if re.sub(r"\s+", " ", line).strip() not in ignore]
    return "\n".join(kept)


def compare(
    pages: list[str],
    markdown: str,
    ignore_lines: Iterable[str] = (),
    thresholds: dict | None = None,
    ocr_pages: Iterable[int] = (),
    unread_pages: Iterable[int] = (),
) -> dict:
    """Compara o Markdown com o texto de cada página.

    Página lida por OCR não tem texto de origem que a confirme: o veredito fica em
    "conferir", para a pessoa olhar a imagem. Página digitalizada que o OCR não leu
    (`unread_pages`) e conversão sem nenhum texto de origem dão "revisar".
    """
    limits = {**DEFAULT_THRESHOLDS, **(thresholds or {})}
    ignore = {re.sub(r"\s+", " ", line).strip() for line in ignore_lines if line.strip()}
    pages = [_drop_lines(page, ignore) for page in pages]

    page_tokens = [words(page) for page in pages]
    source_tokens = [token for tokens in page_tokens for token in tokens]
    md_located = [(token, number) for number, line in markdown_lines(markdown) for token in words(line)]
    md_tokens = [token for token, _ in md_located]

    source_counts = Counter(source_tokens)
    md_counts = Counter(md_tokens)
    matched = sum(min(count, md_counts[token]) for token, count in source_counts.items())
    extra = sum(max(0, count - source_counts[token]) for token, count in md_counts.items())
    # Sem nenhum texto de origem não há o que medir: a cobertura é zero, e o motivo vai junto.
    coverage = matched / len(source_tokens) if source_tokens else 0.0
    invented_ratio = extra / len(md_tokens) if md_tokens else 0.0

    pages_report = []
    for number, tokens in enumerate(page_tokens, start=1):
        counts = Counter(tokens)
        hit = sum(min(count, md_counts[token]) for token, count in counts.items())
        pages_report.append({"page": number, "tokens": len(tokens), "coverage": round(hit / len(tokens), 4) if tokens else 1.0})

    md_known = _shingles(md_tokens)
    missing_spans = []
    for number, tokens in enumerate(page_tokens, start=1):
        for start, end in _runs(_covered(tokens, md_known), MIN_MISSING_RUN):
            missing_spans.append({"page": number, "tokens": end - start, "text": " ".join(tokens[start:end])[:240]})

    source_known = _shingles(source_tokens)
    invented_spans = []
    for start, end in _runs(_covered(md_tokens, source_known), MIN_INVENTED_RUN):
        invented_spans.append({
            "line": md_located[start][1],
            "end_line": md_located[end - 1][1],
            "tokens": end - start,
            "text": " ".join(md_tokens[start:end])[:240],
        })

    source_numbers = numbers("\n".join(pages))
    md_numbers = numbers("\n".join(line for _, line in markdown_lines(markdown)))
    invented_numbers = sorted(n for n in md_numbers if n not in source_numbers)
    missing_numbers = sorted(n for n in source_numbers if n not in md_numbers)

    ocr_list = sorted({int(number) for number in ocr_pages})
    unread_list = sorted({int(number) for number in unread_pages})
    within = coverage >= limits["coverage"] and invented_ratio <= limits["invented"] and not invented_numbers
    reason = None
    if not source_tokens:
        reason = "não há texto de referência: nada foi comparado"
    elif unread_list:
        reason = f"{len(unread_list)} página(s) digitalizada(s) sem leitura: o texto delas não entrou no Markdown"
    elif not within:
        reason = "fora da margem: veja os trechos ausentes e inventados abaixo"
    verdict = "revisar" if reason else ("conferir" if ocr_list else "ok")
    return {
        "verdict": verdict,
        "reason": reason,
        "ocr_pages": ocr_list,
        "unread_pages": unread_list,
        "coverage": round(coverage, 4),
        "invented_ratio": round(invented_ratio, 4),
        "source_tokens": len(source_tokens),
        "markdown_tokens": len(md_tokens),
        "pages": pages_report,
        "missing_spans": missing_spans[:MAX_SPANS],
        "invented_spans": invented_spans[:MAX_SPANS],
        "invented_numbers": invented_numbers[:MAX_SPANS],
        "missing_numbers": missing_numbers[:MAX_SPANS],
        "thresholds": limits,
    }
