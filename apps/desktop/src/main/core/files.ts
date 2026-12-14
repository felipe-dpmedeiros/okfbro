/** Utilidades de arquivos do processo principal (sem Electron, testáveis). */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

/**
 * Normaliza um caminho relativo vindo da interface (pasta de destino,
 * arquivo do vault): barras normais, sem `.`, sem `..`, sem começar com `/`.
 */
export function cleanRelative(path: string): string {
  const parts = path
    .replace(/\\/g, '/')
    .split('/')
    .map((part) => part.trim())
    .filter((part) => part !== '' && part !== '.');
  if (parts.some((part) => part === '..')) throw new Error(`caminho inválido: ${path}`);
  return parts.join('/');
}

/** Caminho nativo de um arquivo do vault; recusa sair da raiz. */
export function inside(root: string, path: string): string {
  const base = resolve(root);
  const target = resolve(base, ...cleanRelative(path).split('/'));
  const rel = relative(base, target);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`caminho fora do vault: ${path}`);
  return target;
}

export async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

/** Todos os arquivos abaixo de `root`, em caminhos relativos com `/`. Pula `.git`. */
export async function walkFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(join(dir, entry.name), rel);
      else if (entry.isFile()) out.push(rel);
    }
  };
  if (await exists(root)) await walk(root, '');
  return out.sort();
}

export function sha256File(path: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolvePromise(`sha256:${hash.digest('hex')}`));
  });
}

/** Data e hora local no formato RFC 3339 com fuso, como `2026-12-12T13:05:00-03:00`. */
export function localTimestamp(date = new Date()): string {
  const pad = (value: number) => String(Math.trunc(Math.abs(value))).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(offset / 60)}:${pad(offset % 60)}`
  );
}

/** Data local AAAA-MM-DD. */
export function localDate(date = new Date()): string {
  return localTimestamp(date).slice(0, 10);
}

export const nativeSep = sep;
