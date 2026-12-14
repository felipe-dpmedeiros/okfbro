/**
 * Origem de bundle numa pasta local (Node.js e processo principal do Electron).
 * Não segue links simbólicos que saem da raiz (§3.2, regra 5) e ignora `.git`.
 */
import { lstat, mkdir, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { Bundle, type BundleSource } from './bundle.js';

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[a-zA-Z]:/.test(rel));
}

function toNative(root: string, path: string): string {
  return join(root, ...path.split('/'));
}

export function directorySource(root: string): BundleSource {
  const absolute = resolve(root);
  return {
    label: absolute,
    async listFiles() {
      const realRoot = await realpath(absolute);
      const out: string[] = [];
      const walk = async (dir: string, prefix: string): Promise<void> => {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name === '.git') continue;
          const full = join(dir, entry.name);
          const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
          if (entry.isDirectory()) {
            await walk(full, rel);
          } else if (entry.isFile()) {
            out.push(rel);
          } else if (entry.isSymbolicLink()) {
            try {
              const target = await realpath(full);
              if (!isInside(realRoot, target)) continue;
              if ((await stat(full)).isFile()) out.push(rel);
            } catch {
              // Link quebrado: não existe para o bundle.
            }
          }
        }
      };
      await walk(absolute, '');
      return out;
    },
    async readFile(path) {
      return new Uint8Array(await readFile(toNative(absolute, path)));
    },
  };
}

export async function openBundle(root: string): Promise<Bundle> {
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`${root} não é uma pasta`);
  return Bundle.open(directorySource(root));
}

/** Grava um arquivo do bundle, criando as pastas. Recusa caminhos fora da raiz. */
export async function writeBundleFile(root: string, path: string, content: string): Promise<void> {
  const absolute = resolve(root);
  const target = toNative(absolute, path);
  if (!isInside(absolute, target)) throw new Error(`caminho fora do bundle: ${path}`);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, 'utf8');
}

export async function removeBundleFile(root: string, path: string): Promise<void> {
  const absolute = resolve(root);
  const target = toNative(absolute, path);
  if (!isInside(absolute, target)) throw new Error(`caminho fora do bundle: ${path}`);
  const info = await lstat(target).catch(() => null);
  if (info?.isFile()) await rm(target);
}
