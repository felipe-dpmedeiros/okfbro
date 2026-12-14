/** Nomes de arquivo e ids gerados pelo app. */
import { randomBytes } from 'node:crypto';

/** Minúsculas, sem acento, palavras separadas por hífen. */
export function slugify(text: string, maxLength = 60): string {
  const slug = text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cut = slug.length > maxLength ? slug.slice(0, maxLength).replace(/-[^-]*$/, '') || slug.slice(0, maxLength) : slug;
  return cut.replace(/-+$/g, '') || 'documento';
}

/**
 * Primeiro nome livre: `base`, `base-2`, `base-3`... A comparação ignora
 * maiúsculas, porque Windows e macOS não diferenciam e a spec pede para evitar.
 */
export function uniqueName(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((name) => name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Id ordenável no tempo (ULID): 10 caracteres de data e 16 aleatórios. */
export function ulid(now = Date.now(), random: Uint8Array = randomBytes(10)): string {
  let time = '';
  let value = now;
  for (let i = 0; i < 10; i += 1) {
    time = CROCKFORD.charAt(value % 32) + time;
    value = Math.floor(value / 32);
  }
  let bits = 0;
  let buffer = 0;
  let tail = '';
  for (const byte of random) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      tail += CROCKFORD.charAt((buffer >> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  return time + tail.slice(0, 16);
}

/** Id estável de um documento-fonte (`x-okfbro-id`). */
export function documentId(now = Date.now()): string {
  return `doc_${ulid(now)}`;
}
