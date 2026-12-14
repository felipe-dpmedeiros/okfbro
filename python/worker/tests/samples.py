"""Documentos de teste gerados na hora: um PDF mínimo e um .docx mínimo."""

from __future__ import annotations

import zipfile
from pathlib import Path

A4 = (595, 842)


def _pdf_text(text: str) -> bytes:
    data = text.encode("cp1252")
    return data.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def make_pdf(pages: list[list[tuple]], *, title: str | None = None, mod_date: str | None = None) -> bytes:
    """Cada página é uma lista de operações:
    ("text", fonte "F1"|"F2", tamanho, x, y, texto) ou ("image", x, y, largura, altura).
    F1 é Helvetica, F2 é Helvetica-Bold, ambas em WinAnsiEncoding.
    """
    objects: list[bytes] = []

    def add(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    catalog = add(b"")  # preenchido depois
    pages_obj = add(b"")
    font1 = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    font2 = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    pixels = bytes([200, 30, 30, 30, 200, 30, 30, 30, 200, 240, 240, 240])
    image = add(b"<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 12 >>\nstream\n" + pixels + b"\nendstream")
    info_parts = []
    if title:
        info_parts.append(b"/Title (" + _pdf_text(title) + b")")
    if mod_date:
        info_parts.append(b"/ModDate (" + mod_date.encode("ascii") + b")")
    info = add(b"<< " + b" ".join(info_parts) + b" >>")

    kids = []
    for operations in pages:
        stream = b""
        for op in operations:
            if op[0] == "text":
                _, font, size, x, y, text = op
                stream += f"BT /{font} {size} Tf {x} {y} Td (".encode() + _pdf_text(text) + b") Tj ET\n"
            elif op[0] == "image":
                _, x, y, width, height = op
                stream += f"q {width} 0 0 {height} {x} {y} cm /Im1 Do Q\n".encode()
        content = add(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"endstream")
        page = add(
            f"<< /Type /Page /Parent {pages_obj} 0 R /MediaBox [0 0 {A4[0]} {A4[1]}] /Contents {content} 0 R "
            f"/Resources << /Font << /F1 {font1} 0 R /F2 {font2} 0 R >> /XObject << /Im1 {image} 0 R >> >> >>".encode()
        )
        kids.append(page)
    objects[catalog - 1] = f"<< /Type /Catalog /Pages {pages_obj} 0 R >>".encode()
    objects[pages_obj - 1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>".encode()

    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R /Info {info} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def header_footer(page: int, total: int) -> list[tuple]:
    return [
        ("text", "F1", 8, 72, 810, "Empresa X — Confidencial"),
        ("text", "F1", 8, 270, 30, f"Página {page} de {total}"),
    ]


def architecture_pdf() -> bytes:
    """Documento de três páginas com títulos, parágrafos, lista, figura, cabeçalho e rodapé."""
    page1 = header_footer(1, 3) + [
        ("text", "F2", 20, 72, 760, "Arquitetura do Sistema X"),
        ("text", "F2", 15, 72, 720, "Visão geral"),
        ("text", "F1", 11, 72, 690, "O Sistema X recebe pedidos dos canais digitais e"),
        ("text", "F1", 11, 72, 676, "os envia para o motor de regras, que valida os"),
        ("text", "F1", 11, 72, 662, "dados em até 42 segundos."),
        ("text", "F1", 11, 72, 630, "Este documento descreve a versão 3 da arquitetura."),
        ("text", "F2", 15, 72, 590, "Componentes"),
        ("text", "F1", 11, 72, 560, "• Gateway de entrada com autenticação."),
        ("text", "F1", 11, 72, 546, "• Motor de regras com cache local."),
    ]
    page2 = header_footer(2, 3) + [
        ("image", 150, 450, 300, 150),
        ("text", "F1", 11, 72, 420, "A figura acima mostra o fluxo entre os componentes"),
        ("text", "F1", 11, 72, 406, "e os pontos de integração com o legado."),
    ]
    page3 = header_footer(3, 3) + [
        ("text", "F2", 15, 72, 760, "Prazos"),
        ("text", "F1", 11, 72, 730, "A migração termina em 2027 e custa 1.500 horas de trabalho."),
    ]
    return make_pdf([page1, page2, page3], title="Arquitetura do Sistema X", mod_date="D:20261130120000-03'00'")


EXPECTED_ARCHITECTURE_MD = """# Arquitetura do Sistema X

## Visão geral

O Sistema X recebe pedidos dos canais digitais e os envia para o motor de regras, que valida os dados em até 42 segundos.

Este documento descreve a versão 3 da arquitetura.

## Componentes

- Gateway de entrada com autenticação.
- Motor de regras com cache local.

![Figura 1 da página 2](assets/sistema-x/p02-fig1.png)

> **Descrição da figura (página 2):** PENDENTE: descreva o que a figura mostra e os textos importantes dela.

A figura acima mostra o fluxo entre os componentes e os pontos de integração com o legado.

## Prazos

A migração termina em 2027 e custa 1.500 horas de trabalho.
"""

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def make_docx(path: Path) -> None:
    document = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W_NS}" xmlns:r="{R_NS}"><w:body>
<w:p><w:pPr><w:pStyle w:val="Ttulo"/></w:pPr><w:r><w:t>Documento de Teste</w:t></w:r></w:p>
<w:p><w:pPr><w:pStyle w:val="Ttulo1"/></w:pPr><w:r><w:t>Introdução</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Texto com </w:t></w:r><w:hyperlink r:id="rId5"><w:r><w:t>link</w:t></w:r></w:hyperlink><w:r><w:t xml:space="preserve"> e mais.</w:t></w:r><w:del><w:r><w:delText>apagado</w:delText></w:r></w:del></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Item da lista</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>"""
    styles = f"""<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="{W_NS}">
<w:style w:type="paragraph" w:styleId="Ttulo"><w:name w:val="Title"/></w:style>
<w:style w:type="paragraph" w:styleId="Ttulo1"><w:name w:val="heading 1"/></w:style>
</w:styles>"""
    numbering = f"""<?xml version="1.0" encoding="UTF-8"?>
<w:numbering xmlns:w="{W_NS}">
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>"""
    rels = """<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"/>
</Relationships>"""
    core = """<?xml version="1.0" encoding="UTF-8"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
<dc:title>Documento de Teste</dc:title><dcterms:modified>2026-11-20T10:00:00Z</dcterms:modified>
</cp:coreProperties>"""
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("word/document.xml", document)
        archive.writestr("word/styles.xml", styles)
        archive.writestr("word/numbering.xml", numbering)
        archive.writestr("word/_rels/document.xml.rels", rels)
        archive.writestr("docProps/core.xml", core)


EXPECTED_DOCX_MD = """# Documento de Teste

## Introdução

Texto com [link](https://example.com) e mais.

- Item da lista

| A | B |
| --- | --- |
| 1 | 2 |
"""
