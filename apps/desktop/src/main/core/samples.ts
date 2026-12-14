/**
 * Arquivos de exemplo do teste de fumaça, gerados na hora: o PDF de três
 * páginas de `python/worker/tests/samples.py` (o teste `samples.test.ts`
 * confere que os bytes são os mesmos) e um vault OKF mínimo. Assim o teste
 * roda também no app empacotado, sem o repositório e sem o venv.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type Font = 'F1' | 'F2';
type Operation =
  | readonly ['text', Font, number, number, number, string]
  | readonly ['image', number, number, number, number];

const A4 = [595, 842] as const;

/** Caracteres do Windows-1252 entre 0x80 e 0x9F; o resto coincide com o Latin-1. */
const CP1252: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89,
  'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95,
  '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f,
};

function cp1252(text: string): Buffer {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    const mapped = CP1252[char] ?? (code < 0x80 || (code >= 0xa0 && code <= 0xff) ? code : undefined);
    if (mapped === undefined) throw new Error(`caractere fora do Windows-1252: ${char}`);
    bytes.push(mapped);
  }
  return Buffer.from(bytes);
}

/** Texto de um operador `Tj`, com `\`, `(` e `)` escapados. */
function pdfText(text: string): Buffer {
  const escaped: number[] = [];
  for (const byte of cp1252(text)) {
    if (byte === 0x5c || byte === 0x28 || byte === 0x29) escaped.push(0x5c);
    escaped.push(byte);
  }
  return Buffer.from(escaped);
}

const ascii = (text: string) => Buffer.from(text, 'latin1');

/** PDF mínimo com Helvetica (F1), Helvetica-Bold (F2) e uma imagem 2×2 (Im1). */
export function makePdf(pages: readonly (readonly Operation[])[], options: { title?: string; modDate?: string } = {}): Buffer {
  const objects: Buffer[] = [];
  const add = (body: Buffer): number => objects.push(body);

  const catalog = add(Buffer.alloc(0));
  const pagesObject = add(Buffer.alloc(0));
  const font1 = add(ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
  const font2 = add(ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
  const pixels = Buffer.from([200, 30, 30, 30, 200, 30, 30, 30, 200, 240, 240, 240]);
  const image = add(
    Buffer.concat([
      ascii('<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 12 >>\nstream\n'),
      pixels,
      ascii('\nendstream'),
    ]),
  );
  const infoParts: Buffer[] = [];
  if (options.title) infoParts.push(Buffer.concat([ascii('/Title ('), pdfText(options.title), ascii(')')]));
  if (options.modDate) infoParts.push(ascii(`/ModDate (${options.modDate})`));
  const info = add(Buffer.concat([ascii('<< '), ...infoParts.flatMap((part, i) => (i > 0 ? [ascii(' '), part] : [part])), ascii(' >>')]));

  const kids: number[] = [];
  for (const operations of pages) {
    const stream: Buffer[] = [];
    for (const op of operations) {
      if (op[0] === 'text') {
        const [, font, size, x, y, text] = op;
        stream.push(ascii(`BT /${font} ${size} Tf ${x} ${y} Td (`), pdfText(text), ascii(') Tj ET\n'));
      } else {
        const [, x, y, width, height] = op;
        stream.push(ascii(`q ${width} 0 0 ${height} ${x} ${y} cm /Im1 Do Q\n`));
      }
    }
    const content = Buffer.concat(stream);
    const contentObject = add(Buffer.concat([ascii(`<< /Length ${content.length} >>\nstream\n`), content, ascii('endstream')]));
    kids.push(
      add(
        ascii(
          `<< /Type /Page /Parent ${pagesObject} 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] /Contents ${contentObject} 0 R ` +
            `/Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> /XObject << /Im1 ${image} 0 R >> >> >>`,
        ),
      ),
    );
  }
  objects[catalog - 1] = ascii(`<< /Type /Catalog /Pages ${pagesObject} 0 R >>`);
  objects[pagesObject - 1] = ascii(`<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] /Count ${kids.length} >>`);

  const out: Buffer[] = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  let length = out[0]?.length ?? 0;
  const push = (chunk: Buffer) => {
    out.push(chunk);
    length += chunk.length;
  };
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(length);
    push(Buffer.concat([ascii(`${index + 1} 0 obj\n`), body, ascii('\nendobj\n')]));
  });
  const xref = length;
  push(ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`));
  for (const offset of offsets) push(ascii(`${String(offset).padStart(10, '0')} 00000 n \n`));
  push(ascii(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(out);
}

function headerFooter(page: number, total: number): Operation[] {
  return [
    ['text', 'F1', 8, 72, 810, 'Empresa X — Confidencial'],
    ['text', 'F1', 8, 270, 30, `Página ${page} de ${total}`],
  ];
}

/** Documento de três páginas com títulos, parágrafos, lista, figura, cabeçalho e rodapé. */
export function architecturePdf(): Buffer {
  const page1: Operation[] = [
    ...headerFooter(1, 3),
    ['text', 'F2', 20, 72, 760, 'Arquitetura do Sistema X'],
    ['text', 'F2', 15, 72, 720, 'Visão geral'],
    ['text', 'F1', 11, 72, 690, 'O Sistema X recebe pedidos dos canais digitais e'],
    ['text', 'F1', 11, 72, 676, 'os envia para o motor de regras, que valida os'],
    ['text', 'F1', 11, 72, 662, 'dados em até 42 segundos.'],
    ['text', 'F1', 11, 72, 630, 'Este documento descreve a versão 3 da arquitetura.'],
    ['text', 'F2', 15, 72, 590, 'Componentes'],
    ['text', 'F1', 11, 72, 560, '• Gateway de entrada com autenticação.'],
    ['text', 'F1', 11, 72, 546, '• Motor de regras com cache local.'],
  ];
  const page2: Operation[] = [
    ...headerFooter(2, 3),
    ['image', 150, 450, 300, 150],
    ['text', 'F1', 11, 72, 420, 'A figura acima mostra o fluxo entre os componentes'],
    ['text', 'F1', 11, 72, 406, 'e os pontos de integração com o legado.'],
  ];
  const page3: Operation[] = [
    ...headerFooter(3, 3),
    ['text', 'F2', 15, 72, 760, 'Prazos'],
    ['text', 'F1', 11, 72, 730, 'A migração termina em 2027 e custa 1.500 horas de trabalho.'],
  ];
  return makePdf([page1, page2, page3], { title: 'Arquitetura do Sistema X', modDate: "D:20261130120000-03'00'" });
}

/** Vault OKF v0.3 mínimo: só o `index.md` da raiz, com o `okf_version`. */
export async function writeSampleVault(root: string): Promise<void> {
  await mkdir(root, { recursive: true });
  await writeFile(
    join(root, 'index.md'),
    [
      '---',
      'okf_version: "0.3"',
      'title: Vault de exemplo',
      'description: Vault mínimo criado pelo teste de fumaça do OKFBro.',
      '---',
      '',
      '# Vault de exemplo',
      '',
    ].join('\n'),
    'utf8',
  );
}
