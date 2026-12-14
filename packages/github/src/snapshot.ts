/**
 * Cópia do vault sem Git: leitura do .tar.gz do GitHub, hash de blob do Git
 * e comparação de manifestos (o que mudou aqui, o que mudou lá).
 */
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

/** O id que o Git daria ao conteúdo (`git hash-object`). */
export function gitBlobSha(data: Uint8Array): string {
  const hash = createHash('sha1');
  hash.update(`blob ${data.byteLength}\0`);
  hash.update(data);
  return hash.digest('hex');
}

export interface TarEntry {
  path: string;
  type: 'file' | 'directory' | 'symlink' | 'other';
  data: Uint8Array;
  mode: number;
  linkpath?: string;
}

export interface TarContents {
  entries: TarEntry[];
  /** O GitHub grava o commit no cabeçalho global (`comment=`). */
  comment?: string;
}

const decoder = new TextDecoder('utf-8');

function text(block: Uint8Array, start: number, length: number): string {
  const slice = block.subarray(start, start + length);
  const end = slice.indexOf(0);
  return decoder.decode(end >= 0 ? slice.subarray(0, end) : slice);
}

function octal(block: Uint8Array, start: number, length: number): number {
  const first = block[start] ?? 0;
  if (first & 0x80) {
    // Formato base 256 do GNU para tamanhos grandes.
    let value = 0;
    for (let i = start + 1; i < start + length; i += 1) value = value * 256 + (block[i] ?? 0);
    return value;
  }
  const raw = text(block, start, length).trim();
  return raw ? Number.parseInt(raw, 8) : 0;
}

function paxRecords(data: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {};
  let offset = 0;
  while (offset < data.length) {
    const space = data.indexOf(0x20, offset);
    if (space < 0) break;
    const length = Number.parseInt(decoder.decode(data.subarray(offset, space)), 10);
    if (!Number.isFinite(length) || length <= 0) break;
    const record = decoder.decode(data.subarray(space + 1, offset + length - 1));
    const equals = record.indexOf('=');
    if (equals > 0) out[record.slice(0, equals)] = record.slice(equals + 1);
    offset += length;
  }
  return out;
}

function checksumOk(block: Uint8Array): boolean {
  const stored = octal(block, 148, 8);
  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += i >= 148 && i < 156 ? 0x20 : (block[i] ?? 0);
  return sum === stored;
}

/** Lê um arquivo tar (ustar, pax e nomes longos do GNU). */
export function readTar(bytes: Uint8Array): TarContents {
  const entries: TarEntry[] = [];
  let comment: string | undefined;
  let offset = 0;
  let pending: Record<string, string> = {};
  let longName: string | undefined;
  let longLink: string | undefined;
  while (offset + 512 <= bytes.length) {
    const header = bytes.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    if (!checksumOk(header)) throw new Error(`arquivo tar corrompido na posição ${offset}`);
    const size = octal(header, 124, 12);
    const type = String.fromCharCode(header[156] ?? 0);
    const dataStart = offset + 512;
    const data = bytes.subarray(dataStart, dataStart + size);
    if (data.length < size) throw new Error('arquivo tar incompleto');
    offset = dataStart + Math.ceil(size / 512) * 512;

    if (type === 'x') {
      pending = { ...pending, ...paxRecords(data) };
      continue;
    }
    if (type === 'g') {
      const global = paxRecords(data);
      if (global.comment) comment = global.comment;
      continue;
    }
    if (type === 'L') {
      longName = text(data, 0, data.length);
      continue;
    }
    if (type === 'K') {
      longLink = text(data, 0, data.length);
      continue;
    }
    const prefix = text(header, 345, 155);
    const name = text(header, 0, 100);
    const path = pending.path ?? longName ?? (prefix ? `${prefix}/${name}` : name);
    const linkpath = pending.linkpath ?? longLink ?? (text(header, 157, 100) || undefined);
    pending = {};
    longName = undefined;
    longLink = undefined;
    const kind: TarEntry['type'] =
      type === '0' || type === '\0' || type === '7' ? 'file' : type === '5' ? 'directory' : type === '2' ? 'symlink' : 'other';
    entries.push({ path, type: kind, data: kind === 'file' ? data : new Uint8Array(), mode: octal(header, 100, 8), linkpath });
  }
  return { entries, comment };
}

/** Lê um .tar.gz. `maxBytes` limita o tamanho descompactado (contra arquivos-bomba). */
export function readTarGz(bytes: Uint8Array, maxBytes = 2 * 1024 ** 3): TarContents {
  return readTar(new Uint8Array(gunzipSync(bytes, { maxOutputLength: maxBytes })));
}

export interface Snapshot {
  /** Commit do .tar.gz, quando o GitHub informa. */
  commit?: string;
  /** Caminho relativo à raiz do repositório → conteúdo. */
  files: Map<string, Uint8Array>;
  skipped: { path: string; reason: string }[];
}

/** Caminho seguro para gravar no disco em qualquer sistema. */
export function unsafePathReason(path: string): string | undefined {
  if (!path || path.startsWith('/') || /^[A-Za-z]:/.test(path)) return 'caminho absoluto';
  const parts = path.split('/');
  if (parts.some((part) => part === '..' || part === '.' || part === '')) return 'caminho com . ou ..';
  if (/[\\<>:"|?*\u0000-\u001f]/.test(path)) return 'caractere que o Windows não aceita';
  if (parts.some((part) => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part) || /[. ]$/.test(part))) {
    return 'nome reservado no Windows';
  }
  return undefined;
}

/**
 * Arquivos do .tar.gz do GitHub, sem a pasta `dono-repo-commit/` do topo.
 * Links simbólicos e caminhos perigosos ficam de fora, com o motivo.
 */
export function snapshotFromTarball(bytes: Uint8Array): Snapshot {
  const { entries, comment } = readTarGz(bytes);
  const files = new Map<string, Uint8Array>();
  const skipped: Snapshot['skipped'] = [];
  for (const entry of entries) {
    const slash = entry.path.indexOf('/');
    const path = slash >= 0 ? entry.path.slice(slash + 1).replace(/\/+$/, '') : '';
    if (!path || entry.type === 'directory') continue;
    if (entry.type !== 'file') {
      skipped.push({ path, reason: entry.type === 'symlink' ? 'link simbólico' : 'tipo de arquivo não suportado' });
      continue;
    }
    const reason = unsafePathReason(path);
    if (reason) {
      skipped.push({ path, reason });
      continue;
    }
    files.set(path, entry.data);
  }
  return { commit: comment && /^[0-9a-f]{40}$/.test(comment) ? comment : undefined, files, skipped };
}

/** Caminho → hash de blob do Git. */
export type Manifest = Record<string, string>;

export function manifestOf(files: Map<string, Uint8Array>): Manifest {
  const out: Manifest = {};
  for (const [path, data] of [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) out[path] = gitBlobSha(data);
  return out;
}

export interface ManifestChanges {
  added: string[];
  modified: string[];
  deleted: string[];
}

export function diffManifests(base: Manifest, current: Manifest): ManifestChanges {
  const added: string[] = [];
  const modified: string[] = [];
  const deleted: string[] = [];
  for (const [path, sha] of Object.entries(current)) {
    if (!(path in base)) added.push(path);
    else if (base[path] !== sha) modified.push(path);
  }
  for (const path of Object.keys(base)) if (!(path in current)) deleted.push(path);
  return { added: added.sort(), modified: modified.sort(), deleted: deleted.sort() };
}

export interface RefreshPlan {
  /** Pegar a versão do GitHub (o local não mudou, ou é um arquivo gerado). */
  takeRemote: string[];
  /** Apagar aqui, porque foi apagado lá e o local não mudou. */
  deleteLocal: string[];
  /** Manter a mudança local, porque lá não mudou. */
  keepLocal: string[];
  /** Arquivos gerados (index.md, log.md) que mudaram dos dois lados: gerar de novo depois. */
  regenerate: string[];
  /** Mudaram aqui e lá de formas diferentes. */
  conflicts: string[];
}

/**
 * Merge de 3 vias por arquivo para atualizar a área de trabalho com a branch
 * padrão: base é o manifesto do download, local é o disco, remoto é o novo commit.
 */
export function planRefresh(
  base: Manifest,
  local: Manifest,
  remote: Manifest,
  isGenerated: (path: string) => boolean = () => false,
): RefreshPlan {
  const plan: RefreshPlan = { takeRemote: [], deleteLocal: [], keepLocal: [], regenerate: [], conflicts: [] };
  const paths = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
  for (const path of [...paths].sort()) {
    const b = base[path];
    const l = local[path];
    const r = remote[path];
    if (l === b) {
      if (r === b) continue;
      if (r === undefined) plan.deleteLocal.push(path);
      else plan.takeRemote.push(path);
      continue;
    }
    if (r === b || r === l) {
      if (r !== l) plan.keepLocal.push(path);
      continue;
    }
    if (isGenerated(path)) {
      plan.regenerate.push(path);
      if (r === undefined) plan.deleteLocal.push(path);
      else plan.takeRemote.push(path);
      continue;
    }
    plan.conflicts.push(path);
  }
  return plan;
}
