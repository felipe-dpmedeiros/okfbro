/**
 * Utilitários de texto que reproduzem o comportamento do validador oficial
 * (Python) onde isso muda o resultado: quebra de linhas, BOM, valores em
 * branco e decodificação de %XX.
 */

const BOM = '﻿';

/** Separadores de linha de `str.splitlines()` do Python. */
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/;

/**
 * Divide o texto em linhas como `str.splitlines()` do Python: uma quebra no
 * fim não gera uma linha vazia extra, e o texto vazio não tem linhas.
 */
export function splitLines(text: string): string[] {
  if (text === '') return [];
  const parts = text.split(LINE_BREAK);
  if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();
  return parts;
}

/** Decodifica UTF-8 estrito. Devolve null quando os bytes não são UTF-8 válido. */
export function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    let start = 0;
    while (text.startsWith(BOM, start)) start += BOM.length;
    return text.slice(start);
  } catch {
    return null;
  }
}

/** §11.2: null, texto vazio e lista vazia valem como chave ausente. */
export function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/** §11.2: um item sozinho vale como lista de um item. */
export function asList(value: unknown): unknown[] {
  if (isBlank(value)) return [];
  return Array.isArray(value) ? value : [value];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

/** Texto de um valor como o `str()` do Python o escreveria (usado para ids). */
export function pyStr(value: unknown): string {
  if (value === true) return 'True';
  if (value === false) return 'False';
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'bigint') return String(value);
  return JSON.stringify(value);
}

/** Valor para mostrar numa mensagem. */
export function show(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Nome do tipo YAML de um valor, para mensagens. */
export function yamlTypeName(value: unknown): string {
  if (typeof value === 'number') return Number.isInteger(value) ? 'número inteiro' : 'número';
  if (typeof value === 'boolean') return 'booleano';
  if (Array.isArray(value)) return 'lista';
  if (isRecord(value)) return 'mapeamento';
  return typeof value;
}

/**
 * Decodifica sequências %XX como o `urllib.parse.unquote` do Python: bytes
 * seguidos viram UTF-8, bytes inválidos viram U+FFFD e um % solto fica como está.
 */
export function percentDecode(value: string): string {
  if (!value.includes('%')) return value;
  const decoder = new TextDecoder('utf-8');
  let out = '';
  let bytes: number[] = [];
  const flush = () => {
    if (bytes.length > 0) {
      out += decoder.decode(new Uint8Array(bytes));
      bytes = [];
    }
  };
  for (let i = 0; i < value.length; ) {
    const hex = value.slice(i + 1, i + 3);
    if (value[i] === '%' && /^[0-9a-fA-F]{2}$/.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      i += 3;
      continue;
    }
    flush();
    const char = String.fromCodePoint(value.codePointAt(i) ?? 0);
    out += char;
    i += char.length;
  }
  flush();
  return out;
}

/** Junta espaços e quebras de linha num espaço só. */
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Chave de ordenação estável e independente do sistema: sem acentos, minúsculas. */
export function sortKey(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function compareText(a: string, b: string): number {
  const ka = sortKey(a);
  const kb = sortKey(b);
  if (ka !== kb) return ka < kb ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
