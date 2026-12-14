/**
 * Leitura do corpo Markdown (§4.2: CommonMark com tabelas e notas de rodapé
 * do GFM). O validador oficial usa expressões regulares linha a linha; aqui o
 * corpo passa por um parser de verdade, então links dentro de blocos de
 * código, colchetes escapados e títulos dentro de cercas não viram achados.
 */
import type { Definition, Heading, ListItem, Nodes, Paragraph, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { toString } from 'mdast-util-to-string';
import { gfm } from 'micromark-extension-gfm';
import { visit } from 'unist-util-visit';
import { collapseWhitespace } from './text.js';

export function parseMarkdown(text: string): Root {
  return fromMarkdown(text, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
}

export interface Located {
  /** Linha dentro do texto analisado, a partir de 1. */
  line: number;
  column: number;
}

export interface LinkTarget extends Located {
  url: string;
  /** `inline` para `[texto](destino)`, `definition` para `[rótulo]: destino`. */
  form: 'inline' | 'definition';
}

export interface FootnoteMention extends Located {
  label: string;
}

export interface WikiLink extends Located {
  target: string;
}

export interface BodyScan {
  links: LinkTarget[];
  images: LinkTarget[];
  footnotes: FootnoteMention[];
  wikilinks: WikiLink[];
}

const RAW_FOOTNOTE = /(?<!\\)\[\^([^\]\s]+)\]/g;
const RAW_WIKILINK = /(?<!\\)\[\[([^[\]\n]+)\]\]/g;

function startOf(node: Nodes): Located {
  return { line: node.position?.start.line ?? 1, column: node.position?.start.column ?? 1 };
}

function byPosition(a: Located, b: Located): number {
  return a.line - b.line || a.column - b.column;
}

/** Posição de um índice dentro de `text`, a partir de uma posição inicial. */
function advance(from: Located, text: string, index: number): Located {
  let { line, column } = from;
  for (let i = 0; i < index; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

/** Links, imagens, notas de rodapé e wikilinks de um corpo Markdown. */
export function scanBody(body: string, tree: Root = parseMarkdown(body)): BodyScan {
  const links: LinkTarget[] = [];
  const images: LinkTarget[] = [];
  const footnotes: FootnoteMention[] = [];
  const wikilinks: WikiLink[] = [];
  const definitions: Definition[] = [];
  const usage = new Map<string, Set<'link' | 'image'>>();
  const use = (identifier: string, kind: 'link' | 'image') => {
    const set = usage.get(identifier) ?? new Set();
    set.add(kind);
    usage.set(identifier, set);
  };

  visit(tree, (node) => {
    switch (node.type) {
      case 'link':
        links.push({ url: node.url, form: 'inline', ...startOf(node) });
        break;
      case 'image':
        images.push({ url: node.url, form: 'inline', ...startOf(node) });
        break;
      case 'definition':
        definitions.push(node);
        break;
      case 'linkReference':
        use(node.identifier, 'link');
        break;
      case 'imageReference':
        use(node.identifier, 'image');
        break;
      case 'footnoteReference':
      case 'footnoteDefinition':
        footnotes.push({ label: node.label ?? node.identifier, ...startOf(node) });
        break;
      case 'text': {
        const start = node.position?.start.offset;
        const end = node.position?.end.offset;
        if (start === undefined || end === undefined) break;
        const raw = body.slice(start, end);
        const origin = startOf(node);
        for (const match of raw.matchAll(RAW_FOOTNOTE)) {
          footnotes.push({ label: match[1] ?? '', ...advance(origin, raw, match.index) });
        }
        for (const match of raw.matchAll(RAW_WIKILINK)) {
          wikilinks.push({ target: (match[1] ?? '').trim(), ...advance(origin, raw, match.index) });
        }
        break;
      }
      default:
        break;
    }
  });

  // Uma definição usada só por imagens é uma imagem; as demais contam como link (§6.1).
  for (const definition of definitions) {
    const kinds = usage.get(definition.identifier);
    const target = { url: definition.url, form: 'definition' as const, ...startOf(definition) };
    if (kinds && kinds.size === 1 && kinds.has('image')) images.push(target);
    else links.push(target);
  }

  links.sort(byPosition);
  images.sort(byPosition);
  footnotes.sort(byPosition);
  wikilinks.sort(byPosition);
  return { links, images, footnotes, wikilinks };
}

function lineAt(text: string, offset: number): string {
  const end = text.indexOf('\n', offset);
  return text.slice(offset, end < 0 ? text.length : end);
}

/** Título no estilo ATX (`## Texto`), e não sublinhado com `---` ou `===`. */
function isAtx(heading: Heading, text: string): boolean {
  const offset = heading.position?.start.offset;
  return offset !== undefined && /^[ \t]*#/.test(lineAt(text, offset));
}

/** Texto do título como foi escrito, sem os `#` de abertura e de fechamento. */
function headingSource(heading: Heading, text: string): string {
  const first = heading.children[0];
  const last = heading.children[heading.children.length - 1];
  const start = first?.position?.start.offset;
  const end = last?.position?.end.offset;
  if (start === undefined || end === undefined) return '';
  return text.slice(start, end).trim();
}

export interface HeadingInfo extends Located {
  depth: number;
  /** Texto como foi escrito (com a marcação inline). */
  source: string;
}

/** Títulos ATX no nível de cima do documento (fora de citações, listas e código). */
export function topHeadings(text: string, tree: Root = parseMarkdown(text)): HeadingInfo[] {
  const out: HeadingInfo[] = [];
  for (const node of tree.children) {
    if (node.type === 'heading' && isAtx(node, text)) {
      out.push({ depth: node.depth, source: headingSource(node, text), ...startOf(node) });
    }
  }
  return out;
}

function isFenced(node: Nodes, text: string): boolean {
  const offset = node.position?.start.offset;
  return offset !== undefined && /^[ \t>]*(```|~~~)/.test(lineAt(text, offset));
}

function countFenced(node: Nodes, text: string): number {
  if (node.type === 'code') return isFenced(node, text) ? 1 : 0;
  if (!('children' in node)) return 0;
  let total = 0;
  for (const child of node.children as Nodes[]) total += countFenced(child, text);
  return total;
}

/**
 * §10.3: blocos cercados na seção `Computation`. A seção começa num título
 * ATX chamado Computation, de qualquer nível, e termina no próximo título do
 * mesmo nível ou de um nível acima.
 */
export function computationFenceCount(body: string, tree: Root = parseMarkdown(body)): number {
  let level: number | null = null;
  let count = 0;
  for (const node of tree.children) {
    if (node.type === 'heading' && isAtx(node, body)) {
      if (level !== null && node.depth <= level) break;
      if (level === null && headingSource(node, body).toLowerCase() === 'computation') {
        level = node.depth;
        continue;
      }
    }
    if (level !== null) count += countFenced(node, body);
  }
  return count;
}

export interface IndexEntry extends Located {
  url: string;
  title: string;
  description: string;
}

/** Entradas de lista de um index.md: `* [Título](destino) - descrição`. */
export function indexEntries(body: string, tree: Root = parseMarkdown(body)): IndexEntry[] {
  const out: IndexEntry[] = [];
  visit(tree, 'listItem', (item: ListItem) => {
    const paragraph = item.children[0];
    if (!paragraph || paragraph.type !== 'paragraph') return;
    const link = (paragraph as Paragraph).children.find((child) => child.type === 'link');
    if (!link || link.type !== 'link') return;
    const after = link.position?.end.offset;
    const end = paragraph.position?.end.offset;
    const tail = after !== undefined && end !== undefined ? body.slice(after, end) : '';
    out.push({
      url: link.url,
      title: collapseWhitespace(toString(link)),
      description: collapseWhitespace(tail.replace(/^\s*[-–—:]\s*/, '')),
      ...startOf(link),
    });
  });
  return out;
}
