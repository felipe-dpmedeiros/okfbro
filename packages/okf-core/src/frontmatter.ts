/**
 * Separação e leitura do frontmatter (§4), com as mesmas regras do validador
 * oficial: a primeira linha é exatamente `---`, o bloco termina na próxima
 * linha que é exatamente `---`, e o conteúdo é YAML 1.2 com o schema core.
 */
import { Document, isAlias, isCollection, isMap, isScalar, isSeq, LineCounter, parseDocument } from 'yaml';
import { isRecord, splitLines } from './text.js';

export type FrontmatterState =
  | { kind: 'ok'; meta: Record<string, unknown>; document: Document }
  | { kind: 'absent' }
  /** Chave repetida. `line` é a linha no arquivo. */
  | { kind: 'duplicate'; key: string; line: number }
  | { kind: 'invalid'; reason: string };

export interface SplitDocument {
  state: FrontmatterState;
  /** Corpo depois do frontmatter, com as linhas unidas por `\n`. */
  body: string;
  /** Linha do arquivo (a partir de 1) onde o corpo começa. */
  bodyLine: number;
  /** Há um bloco de frontmatter fechado por `---` (válido ou não). */
  closed: boolean;
}

export function startsWithFrontmatter(text: string): boolean {
  const lines = splitLines(text);
  return lines.length > 0 && lines[0] === '---';
}

type YamlResult =
  | { kind: 'ok'; value: unknown; document: Document }
  | { kind: 'duplicate'; key: string; line: number }
  | { kind: 'error'; message: string };

/** Lê um bloco YAML. `line` de uma chave repetida é a linha dentro do bloco. */
export function parseYamlBlock(block: string): YamlResult {
  const lineCounter = new LineCounter();
  const document = parseDocument(block, {
    version: '1.2',
    schema: 'core',
    uniqueKeys: false,
    prettyErrors: false,
    lineCounter,
  });
  const error = document.errors[0];
  if (error) return { kind: 'error', message: error.message.split('\n')[0] ?? error.message };
  const duplicate = findDuplicateKey(document.contents, lineCounter);
  if (duplicate) return { kind: 'duplicate', ...duplicate };
  try {
    return { kind: 'ok', value: document.toJS({ maxAliasCount: 100 }), document };
  } catch (cause) {
    return { kind: 'error', message: cause instanceof Error ? cause.message : String(cause) };
  }
}

function keyIdentity(key: unknown): string {
  if (isScalar(key)) return `${typeof key.value}:${String(key.value)}`;
  if (key === null || key === undefined) return 'null:';
  return `node:${JSON.stringify((key as { toJSON?: () => unknown }).toJSON?.() ?? String(key))}`;
}

function keyLabel(key: unknown): string {
  if (isScalar(key)) return String(key.value);
  return String(key);
}

/**
 * Procura a primeira chave repetida, mapeamento por mapeamento, em largura:
 * primeiro as chaves da raiz, depois as dos mapeamentos de cada nível. É a
 * ordem em que o PyYAML constrói os nós, então o achado é o mesmo.
 */
function findDuplicateKey(root: unknown, lineCounter: LineCounter): { key: string; line: number } | null {
  const queue: unknown[] = [root];
  while (queue.length > 0) {
    const node = queue.shift();
    if (isAlias(node)) continue;
    if (isMap(node)) {
      const seen = new Set<string>();
      for (const pair of node.items) {
        const identity = keyIdentity(pair.key);
        if (seen.has(identity)) {
          const offset = (pair.key as { range?: [number, number, number] } | null)?.range?.[0] ?? 0;
          return { key: keyLabel(pair.key), line: lineCounter.linePos(offset).line };
        }
        seen.add(identity);
      }
      for (const pair of node.items) if (isCollection(pair.value)) queue.push(pair.value);
    } else if (isSeq(node)) {
      for (const item of node.items) if (isCollection(item)) queue.push(item);
    }
  }
  return null;
}

/** Separa frontmatter e corpo. Não lança erro: um bloco ruim vira um estado. */
export function splitFrontmatter(text: string): SplitDocument {
  const lines = splitLines(text);
  if (lines.length === 0 || lines[0] !== '---') {
    return { state: { kind: 'absent' }, body: lines.join('\n'), bodyLine: 1, closed: false };
  }
  for (let index = 1; index < lines.length; index++) {
    if (lines[index] !== '---') continue;
    const block = lines.slice(1, index).join('\n');
    const body = lines.slice(index + 1).join('\n');
    const bodyLine = index + 2;
    const parsed = parseYamlBlock(block);
    if (parsed.kind === 'duplicate') {
      return { state: { kind: 'duplicate', key: parsed.key, line: parsed.line + 1 }, body, bodyLine, closed: true };
    }
    if (parsed.kind === 'error') {
      return { state: { kind: 'invalid', reason: `YAML inválido (${parsed.message})` }, body, bodyLine, closed: true };
    }
    const meta = parsed.value ?? {};
    if (!isRecord(meta)) {
      return { state: { kind: 'invalid', reason: 'o frontmatter não é um mapeamento YAML' }, body, bodyLine, closed: true };
    }
    return { state: { kind: 'ok', meta, document: parsed.document }, body, bodyLine, closed: true };
  }
  return { state: { kind: 'invalid', reason: 'falta a linha --- que fecha o bloco' }, body: '', bodyLine: lines.length + 1, closed: false };
}
