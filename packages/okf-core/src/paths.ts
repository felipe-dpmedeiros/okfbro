/**
 * Caminhos dentro do bundle, sempre no estilo POSIX e relativos à raiz.
 * A raiz é o texto vazio. Caminhos diferenciam maiúsculas (§6).
 */

export const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
export const RESERVED_NAMES: ReadonlySet<string> = new Set(['index.md', 'log.md']);

export function dirnameOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

export function basenameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** Nome do arquivo sem a extensão `.md`. */
export function stemOf(path: string): string {
  const name = basenameOf(path);
  return name.endsWith('.md') ? name.slice(0, -3) : name;
}

export function joinPath(dir: string, name: string): string {
  return dir === '' ? name : `${dir}/${name}`;
}

/** §3.2: arquivos e pastas cujo nome começa com `.` não fazem parte do bundle. */
export function isDotPath(path: string): boolean {
  return path.split('/').some((part) => part.startsWith('.'));
}

/** Pastas que contêm o caminho, da mais próxima até a raiz (sem incluir a raiz ''). */
export function ancestorsOf(path: string): string[] {
  const out: string[] = [];
  let dir = dirnameOf(path);
  while (dir !== '') {
    out.push(dir);
    dir = dirnameOf(dir);
  }
  return out;
}

/** Resolve `rel` a partir da pasta `base`. Devolve null quando o resultado sai da raiz. */
export function normalizeFrom(base: string, rel: string): string | null {
  const stack = base === '' ? [] : base.split('/');
  for (const segment of rel.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (stack.length === 0) return null;
      stack.pop();
      continue;
    }
    stack.push(segment);
  }
  return stack.join('/');
}

/**
 * Ordem dos arquivos do validador oficial (`sorted()` de `Path`): parte por
 * parte, então `a/b.md` vem antes de `a.md`. O caminho `.` (o bundle) vem primeiro.
 */
export function comparePaths(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '.') return -1;
  if (b === '.') return 1;
  const pa = a.split('/');
  const pb = b.split('/');
  const length = Math.min(pa.length, pb.length);
  for (let i = 0; i < length; i++) {
    const x = pa[i] ?? '';
    const y = pb[i] ?? '';
    if (x !== y) return x < y ? -1 : 1;
  }
  return pa.length - pb.length;
}

/**
 * Codifica um segmento de caminho para usar como destino de link Markdown.
 * Mantém letras acentuadas e codifica só o que quebraria o link ou mudaria
 * o caminho (espaço, parênteses, `#`, `?`, `%`...).
 */
export function encodeLinkSegment(segment: string): string {
  return segment.replace(/[\s%()<>[\]#?\\"`{}|^]/gu, (char) =>
    Array.from(new TextEncoder().encode(char), (byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`).join(''),
  );
}

export function encodeLinkPath(path: string): string {
  return path.split('/').map(encodeLinkSegment).join('/');
}

/** Caminho relativo de `fromDir` até `to` (ambos relativos à raiz). */
export function relativePath(fromDir: string, to: string): string {
  const from = fromDir === '' ? [] : fromDir.split('/');
  const target = to.split('/');
  let common = 0;
  while (common < from.length && common < target.length - 1 && from[common] === target[common]) common++;
  const up = from.length - common;
  return [...Array<string>(up).fill('..'), ...target.slice(common)].join('/');
}
