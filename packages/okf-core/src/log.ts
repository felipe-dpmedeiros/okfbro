/**
 * log.md (§9) montado a partir de fragmentos.
 *
 * Cada mudança grava um arquivo em `.okfbro/changes/` (uma pasta com ponto,
 * então fora do bundle, §3.2). Dois PRs nunca editam a mesma linha, e o log.md
 * é montado de uma vez, com os títulos de data em ordem, o mais novo primeiro.
 *
 * Formato de um fragmento:
 *
 *     ---
 *     date: "2026-12-12"
 *     scope: /arquitetura        # pasta do log.md; padrão: a raiz
 *     kind: Update               # palavra em negrito; opcional
 *     ---
 *     Atualizado o [Sistema X](sistema-x.md) para a versão 3 do PDF.
 *
 * Linhas do corpo que começam com `* ` ou `- ` viram entradas separadas;
 * qualquer outro texto vira uma entrada só.
 */
import { Bundle } from './bundle.js';
import { splitFrontmatter } from './frontmatter.js';
import { dirnameOf, isDotPath, joinPath, normalizeFrom } from './paths.js';
import { collapseWhitespace, compareText, splitLines } from './text.js';
import { parseTimestamp, DATE_RE } from './time.js';

export const CHANGES_DIR = '.okfbro/changes';

export interface LogFragment {
  path: string;
  date: string;
  /** Pasta do log.md, relativa à raiz ('' é a raiz). */
  scope: string;
  kind: string | null;
  entries: string[];
}

export function parseFragment(path: string, text: string): LogFragment | { path: string; error: string } {
  const split = splitFrontmatter(text);
  if (split.state.kind !== 'ok') return { path, error: 'o fragmento precisa de um frontmatter YAML com date' };
  const meta = split.state.meta;
  const date = meta['date'];
  if (typeof date !== 'string' || !DATE_RE.test(date) || parseTimestamp(date) === null) {
    return { path, error: 'date precisa ser uma data AAAA-MM-DD' };
  }
  const rawScope = meta['scope'];
  const scopeText = typeof rawScope === 'string' ? rawScope : '';
  const scope = normalizeFrom('', scopeText.replace(/^\/+/, ''));
  if (scope === null || isDotPath(scope)) return { path, error: `scope ${JSON.stringify(scopeText)} sai do bundle` };
  const kind = typeof meta['kind'] === 'string' && meta['kind'].trim() !== '' ? collapseWhitespace(meta['kind']) : null;

  const lines = splitLines(split.body).map((line) => line.trim()).filter((line) => line !== '');
  const bullets = lines.filter((line) => /^[*-]\s+/.test(line));
  const entries =
    bullets.length > 0 && bullets.length === lines.length
      ? bullets.map((line) => line.replace(/^[*-]\s+/, ''))
      : lines.length > 0
        ? [collapseWhitespace(lines.join(' '))]
        : [];
  if (entries.length === 0) return { path, error: 'o fragmento não tem texto' };
  return { path, date, scope, kind, entries };
}

const DATE_HEADING = /^##\s+(\d{4}-\d{2}-\d{2})\s*$/;

/** Insere entradas sob o título da data, criando o título no lugar certo. */
export function insertLogEntries(existing: string | null, date: string, entries: readonly string[], options: { title?: string } = {}): string {
  const crlf = existing?.includes('\r\n') ?? false;
  const lines = existing === null || existing.trim() === '' ? [] : splitLines(existing);
  const bulletStyle = lines.find((line) => /^[*-] /.test(line))?.[0] ?? '*';
  const rendered = entries.map((entry) => `${bulletStyle} ${entry}`);

  if (lines.length === 0) {
    const title = options.title ?? 'Histórico de mudanças';
    return finish([`# ${title}`, '', `## ${date}`, '', ...rendered], crlf);
  }

  const headings: Array<{ index: number; date: string }> = [];
  let fence: string | null = null;
  lines.forEach((line, index) => {
    const trimmed = line.trimStart();
    if (fence !== null) {
      if (trimmed.startsWith(fence)) fence = null;
      return;
    }
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      fence = trimmed.slice(0, 3);
      return;
    }
    const match = DATE_HEADING.exec(line);
    if (match?.[1]) headings.push({ index, date: match[1] });
  });

  const same = headings.find((heading) => heading.date === date);
  if (same) {
    // As entradas novas vão para o topo da seção, depois de uma linha em branco.
    let at = same.index + 1;
    while (at < lines.length && lines[at]?.trim() === '') at++;
    const next = lines[at];
    const gap = next !== undefined && !/^[*-] /.test(next) ? [''] : [];
    lines.splice(same.index + 1, at - (same.index + 1), '', ...rendered, ...gap);
    return finish(lines, crlf);
  }

  const older = headings.find((heading) => heading.date < date);
  const section = [`## ${date}`, '', ...rendered, ''];
  if (older) {
    const before = lines[older.index - 1];
    lines.splice(older.index, 0, ...(before !== undefined && before.trim() !== '' ? ['', ...section] : section));
  } else if (headings.length > 0) {
    while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') lines.pop();
    lines.push('', ...section);
  } else {
    // Sem títulos de data: entra logo depois do título do arquivo, ou no começo.
    const title = lines.findIndex((line) => /^#\s/.test(line));
    let at = title < 0 ? 0 : title + 1;
    while (at < lines.length && lines[at]?.trim() === '') at++;
    lines.splice(at, 0, ...section);
    if (title >= 0 && lines[title + 1]?.trim() !== '') lines.splice(title + 1, 0, '');
  }
  return finish(lines, crlf);
}

function finish(lines: string[], crlf: boolean): string {
  while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') lines.pop();
  const text = `${lines.join('\n')}\n`;
  return crlf ? text.replace(/\n/g, '\r\n') : text;
}

export function renderEntry(fragment: LogFragment, entry: string): string {
  return fragment.kind ? `**${fragment.kind}**: ${entry}` : entry;
}

export interface LogPlan {
  writes: Array<{ path: string; content: string; previous: string | null }>;
  /** Fragmentos usados, para apagar depois de gravar. */
  consumed: string[];
  problems: Array<{ path: string; error: string }>;
}

/** Monta os log.md a partir dos fragmentos em `.okfbro/changes/`. Não grava nada. */
export async function planLogCompile(bundle: Bundle, options: { title?: string } = {}): Promise<LogPlan> {
  const plan: LogPlan = { writes: [], consumed: [], problems: [] };
  const paths = [...bundle.files].filter((path) => dirnameOf(path) === CHANGES_DIR && path.endsWith('.md')).sort(compareText);
  const byLog = new Map<string, LogFragment[]>();
  for (const path of paths) {
    const text = await bundle.text(path);
    const fragment = text === null ? { path, error: 'o fragmento não está em UTF-8' } : parseFragment(path, text);
    if ('error' in fragment) {
      plan.problems.push(fragment);
      continue;
    }
    const logPath = joinPath(fragment.scope, 'log.md');
    const list = byLog.get(logPath) ?? [];
    list.push(fragment);
    byLog.set(logPath, list);
  }
  for (const [logPath, fragments] of [...byLog].sort((a, b) => compareText(a[0], b[0]))) {
    const previous = bundle.files.has(logPath) ? await bundle.text(logPath) : null;
    let content = previous;
    // Do mais antigo para o mais novo: cada inserção vai para o topo da seção.
    const ordered = [...fragments].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : compareText(a.path, b.path)));
    for (const fragment of ordered) {
      content = insertLogEntries(content, fragment.date, fragment.entries.map((entry) => renderEntry(fragment, entry)), options);
      plan.consumed.push(fragment.path);
    }
    if (content !== null) plan.writes.push({ path: logPath, content, previous });
  }
  return plan;
}

/** Nome de arquivo para um fragmento novo: data e hora UTC mais um apelido. */
export function fragmentFileName(now: Date, slug: string): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const clean = slug
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${CHANGES_DIR}/${stamp}-${clean || 'mudanca'}.md`;
}

export function renderFragment(fragment: { date: string; scope?: string; kind?: string; text: string }): string {
  const lines = ['---', `date: "${fragment.date}"`];
  if (fragment.scope) lines.push(`scope: ${JSON.stringify(`/${fragment.scope.replace(/^\/+/, '')}`)}`);
  if (fragment.kind) lines.push(`kind: ${JSON.stringify(fragment.kind)}`);
  lines.push('---', fragment.text.trim(), '');
  return lines.join('\n');
}
