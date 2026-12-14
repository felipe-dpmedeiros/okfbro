import { gzipSync } from 'node:zlib';
import type { FetchLike } from '../src/http.js';

export interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface Reply {
  status?: number;
  json?: unknown;
  body?: Uint8Array | string;
  headers?: Record<string, string>;
}

export interface Route {
  method?: string;
  /** Trecho do endereço, ou expressão regular. */
  url: string | RegExp;
  /** Para GraphQL: trecho da query. */
  query?: string;
  reply: Reply | ((call: Call) => Reply);
  /** Quantas vezes a rota responde (padrão: sempre). */
  times?: number;
}

/** `fetch` falso: responde pelas rotas e guarda as chamadas. */
export function mockFetch(routes: Route[]): { fetch: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  const used = new Map<Route, number>();
  const fetch: FetchLike = async (input, init) => {
    const method = init?.method ?? 'GET';
    const raw = typeof init?.body === 'string' ? init.body : undefined;
    let body: unknown = raw;
    if (raw?.startsWith('{')) body = JSON.parse(raw);
    else if (raw !== undefined) body = Object.fromEntries(new URLSearchParams(raw));
    const call: Call = { method, url: input, headers: (init?.headers ?? {}) as Record<string, string>, body };
    calls.push(call);
    const query = typeof body === 'object' && body !== null ? String((body as { query?: unknown }).query ?? '') : '';
    const route = routes.find((candidate) => {
      if ((candidate.times ?? Infinity) <= (used.get(candidate) ?? 0)) return false;
      if (candidate.method && candidate.method !== method) return false;
      const matches = typeof candidate.url === 'string' ? input.includes(candidate.url) : candidate.url.test(input);
      return matches && (!candidate.query || query.includes(candidate.query));
    });
    if (!route) return new Response(JSON.stringify({ message: `Not Found: ${method} ${input}` }), { status: 404 });
    used.set(route, (used.get(route) ?? 0) + 1);
    const reply = typeof route.reply === 'function' ? route.reply(call) : route.reply;
    const payload = reply.body ?? JSON.stringify(reply.json ?? {});
    return new Response(payload, { status: reply.status ?? 200, headers: reply.headers });
  };
  return { fetch, calls };
}

const encoder = new TextEncoder();

function field(block: Uint8Array, offset: number, length: number, value: string): void {
  block.set(encoder.encode(value).subarray(0, length), offset);
}

function octal(value: number, length: number): string {
  return `${value.toString(8).padStart(length - 1, '0')}\0`;
}

function header(name: string, size: number, type: string, linkname = ''): Uint8Array {
  const block = new Uint8Array(512);
  field(block, 0, 100, name);
  field(block, 100, 8, octal(0o644, 8));
  field(block, 108, 8, octal(0, 8));
  field(block, 116, 8, octal(0, 8));
  field(block, 124, 12, octal(size, 12));
  field(block, 136, 12, octal(0, 12));
  field(block, 148, 8, '        ');
  field(block, 156, 1, type);
  field(block, 157, 100, linkname);
  field(block, 257, 6, 'ustar\0');
  field(block, 263, 2, '00');
  let sum = 0;
  for (const byte of block) sum += byte;
  field(block, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
  return block;
}

function pad(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(data.length / 512) * 512);
  out.set(data);
  return out;
}

function paxData(records: Record<string, string>): Uint8Array {
  let text = '';
  for (const [key, value] of Object.entries(records)) {
    const body = ` ${key}=${value}\n`;
    let length = encoder.encode(body).length + 1;
    while (`${length}`.length + encoder.encode(body).length !== length) length += 1;
    text += `${length}${body}`;
  }
  return encoder.encode(text);
}

export interface TarInput {
  path: string;
  data?: string | Uint8Array;
  type?: 'file' | 'directory' | 'symlink';
  linkname?: string;
  /** Força o nome longo no formato do GNU (tipo L) em vez de pax. */
  gnuLongName?: boolean;
}

/** Monta um .tar.gz como o do GitHub: cabeçalho global com o commit e nomes longos em pax. */
export function makeTarGz(entries: TarInput[], comment?: string): Uint8Array {
  const parts: Uint8Array[] = [];
  if (comment) {
    const data = paxData({ comment });
    parts.push(header('pax_global_header', data.length, 'g'), pad(data));
  }
  for (const entry of entries) {
    const data = typeof entry.data === 'string' ? encoder.encode(entry.data) : (entry.data ?? new Uint8Array());
    const type = entry.type === 'directory' ? '5' : entry.type === 'symlink' ? '2' : '0';
    let name = entry.path;
    if (encoder.encode(name).length > 99) {
      if (entry.gnuLongName) {
        const long = encoder.encode(`${name}\0`);
        parts.push(header('././@LongLink', long.length, 'L'), pad(long));
      } else {
        const pax = paxData({ path: name });
        parts.push(header('PaxHeader', pax.length, 'x'), pad(pax));
      }
      name = name.slice(0, 90);
    }
    parts.push(header(name, type === '0' ? data.length : 0, type, entry.linkname), pad(type === '0' ? data : new Uint8Array()));
  }
  parts.push(new Uint8Array(1024));
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const tar = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    tar.set(part, offset);
    offset += part.length;
  }
  return new Uint8Array(gzipSync(tar));
}
