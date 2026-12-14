/**
 * Geração dos index.md (§8), no formato do gerador de referência
 * (`reference_agent/bundle/index.py`), sem modelo de linguagem:
 *
 * - um index.md por pasta que tem conceitos nela ou abaixo dela;
 * - entradas agrupadas por `type`, em ordem alfabética, e as subpastas no grupo "Subdirectories";
 * - o frontmatter do index.md da raiz fica como está (§8.1 exige isso);
 * - o texto antes da primeira lista (apresentação da pasta) também fica;
 * - a descrição de uma subpasta vem do índice atual, ou do único item dela.
 */
import type { Root, RootContent } from 'mdast';
import { Bundle, type ParsedFile } from './bundle.js';
import { indexEntries, parseMarkdown } from './markdown.js';
import { basenameOf, dirnameOf, encodeLinkSegment, isDotPath, joinPath, stemOf } from './paths.js';
import { collapseWhitespace, compareText, splitLines } from './text.js';
import { foldersWithConcepts } from './validate/okfbro.js';

export interface IndexOptions {
  /** Título do grupo das subpastas. Padrão: "Subdirectories", como nos bundles oficiais. */
  subdirectoriesHeading?: string;
  /** Campos para o frontmatter de um index.md da raiz que ainda não existe. */
  rootMetadata?: { title?: string; description?: string; license?: string };
}

export interface IndexChange {
  path: string;
  status: 'create' | 'update' | 'unchanged' | 'skipped';
  /** Conteúdo novo (vazio quando `skipped`). */
  content: string;
  previous: string | null;
  reason?: string;
}

interface Entry {
  group: string;
  title: string;
  link: string;
  description: string;
}

interface FolderSummary {
  entries: number;
  onlyDescription: string;
}

function escapeLinkText(text: string): string {
  return collapseWhitespace(text).replace(/[\\[\]]/g, (char) => `\\${char}`);
}

function renderSections(entries: readonly Entry[]): string {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) {
    const list = groups.get(entry.group) ?? [];
    list.push(entry);
    groups.set(entry.group, list);
  }
  const sections: string[] = [];
  for (const group of [...groups.keys()].sort(compareText)) {
    const lines = [`# ${group}`, ''];
    const list = [...(groups.get(group) ?? [])].sort((a, b) => compareText(a.title, b.title) || compareText(a.link, b.link));
    for (const entry of list) {
      const suffix = entry.description ? ` - ${entry.description}` : '';
      lines.push(`* [${escapeLinkText(entry.title)}](${entry.link})${suffix}`);
    }
    sections.push(lines.join('\n'));
  }
  return `${sections.join('\n\n')}\n`;
}

/** Bloco que começa a parte gerada: uma lista, ou um título seguido de lista. */
function generatedStart(tree: Root): RootContent | undefined {
  const children = tree.children;
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (!node) continue;
    if (node.type === 'list') return node;
    if (node.type === 'heading' && children[i + 1]?.type === 'list') return node;
  }
  return undefined;
}

/** Texto antes da parte gerada, para manter na regeneração. */
function preambleOf(body: string): string {
  const tree = parseMarkdown(body);
  const start = generatedStart(tree);
  if (start === undefined) return tree.children.length > 0 ? body.trim() : '';
  return body.slice(0, start.position?.start.offset ?? 0).trim();
}

interface ExistingIndex {
  frontmatter: string | null;
  preamble: string;
  /** Descrição atual de cada destino resolvido. */
  descriptions: Map<string, string>;
  crlf: boolean;
}

function readExisting(bundle: Bundle, path: string, text: string, isRoot: boolean): ExistingIndex | { error: string } {
  const lines = splitLines(text);
  let frontmatter: string | null = null;
  let bodyLines = lines;
  if (lines[0] === '---') {
    const close = lines.indexOf('---', 1);
    if (close < 0) return { error: 'o frontmatter do índice atual não fecha; corrija antes de regenerar' };
    if (isRoot) frontmatter = lines.slice(0, close + 1).join('\n');
    bodyLines = lines.slice(close + 1);
  }
  const body = bodyLines.join('\n');
  const descriptions = new Map<string, string>();
  for (const entry of indexEntries(body)) {
    const resolution = bundle.resolve(path, entry.url, { field: false, rootFallback: false });
    if (resolution.kind !== 'found' || entry.description === '') continue;
    const target = resolution.path.endsWith('/index.md') ? dirnameOf(resolution.path) : resolution.path;
    descriptions.set(target, entry.description);
  }
  return { frontmatter, preamble: preambleOf(body), descriptions, crlf: text.includes('\r\n') };
}

function newRootFrontmatter(options: IndexOptions): string {
  const lines = ['---', 'okf_version: "0.3"'];
  const meta = options.rootMetadata ?? {};
  for (const key of ['title', 'description', 'license'] as const) {
    const value = meta[key];
    if (value) lines.push(`${key}: ${JSON.stringify(collapseWhitespace(value))}`);
  }
  lines.push('---');
  return lines.join('\n');
}

/** Calcula o conteúdo de cada index.md. Não grava nada. */
export async function planIndexes(bundle: Bundle, options: IndexOptions = {}): Promise<IndexChange[]> {
  const subdirectories = options.subdirectoriesHeading ?? 'Subdirectories';
  const parsed = await Promise.all(bundle.conceptCandidates().map((path) => bundle.file(path)));
  const concepts = parsed.filter((file): file is ParsedFile => file !== null && Bundle.isConcept(file));
  const folders = foldersWithConcepts(concepts.map((file) => file.path));
  // Uma subpasta que já tem index.md continua listada, mesmo sem conceitos (só arquivos de apoio).
  const listed = new Set(folders);
  for (const path of bundle.files) {
    if (basenameOf(path) === 'index.md' && !isDotPath(path)) listed.add(dirnameOf(path));
  }
  const order = [...folders].sort((a, b) => {
    const depth = (dir: string) => (dir === '' ? 0 : dir.split('/').length);
    return depth(b) - depth(a) || compareText(a, b);
  });

  const summaries = new Map<string, FolderSummary>();
  const changes: IndexChange[] = [];
  for (const dir of order) {
    const path = joinPath(dir, 'index.md');
    const isRoot = dir === '';
    const previous = bundle.files.has(path) ? await bundle.text(path) : null;
    if (bundle.files.has(path) && previous === null) {
      changes.push({ path, status: 'skipped', content: '', previous: null, reason: 'o índice atual não está em UTF-8' });
      continue;
    }
    const existing = previous === null ? null : readExisting(bundle, path, previous, isRoot);
    if (existing !== null && 'error' in existing) {
      changes.push({ path, status: 'skipped', content: '', previous, reason: existing.error });
      continue;
    }

    const entries: Entry[] = [];
    for (const file of concepts) {
      if (dirnameOf(file.path) !== dir || file.state.kind !== 'ok') continue;
      const meta = file.state.meta;
      const title = typeof meta['title'] === 'string' && meta['title'].trim() !== '' ? meta['title'] : stemOf(file.path);
      const description = typeof meta['description'] === 'string' ? collapseWhitespace(meta['description']) : '';
      entries.push({
        group: collapseWhitespace(String(meta['type'])),
        title,
        link: encodeLinkSegment(basenameOf(file.path)),
        description,
      });
    }
    for (const sub of listed) {
      if (sub === '' || dirnameOf(sub) !== dir) continue;
      const summary = summaries.get(sub);
      const description =
        existing?.descriptions.get(sub) ??
        (summary && summary.entries === 1 ? summary.onlyDescription : '');
      entries.push({
        group: subdirectories,
        title: basenameOf(sub),
        link: `${encodeLinkSegment(basenameOf(sub))}/index.md`,
        description,
      });
    }
    summaries.set(dir, { entries: entries.length, onlyDescription: entries.length === 1 ? (entries[0]?.description ?? '') : '' });

    const parts: string[] = [];
    if (isRoot) parts.push(existing?.frontmatter ?? newRootFrontmatter(options));
    if (existing?.preamble) parts.push(existing.preamble);
    parts.push(renderSections(entries));
    let content = parts.join('\n\n');
    if (existing?.crlf) content = content.replace(/\n/g, '\r\n');

    const same = previous !== null && previous.replace(/\r\n/g, '\n') === content.replace(/\r\n/g, '\n');
    changes.push({ path, status: previous === null ? 'create' : same ? 'unchanged' : 'update', content, previous });
  }
  return changes.sort((a, b) => compareText(a.path, b.path));
}
