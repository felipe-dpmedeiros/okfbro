/** Cliente mínimo da API do GitHub (REST e GraphQL) sobre um `fetch` injetado. */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface GitHubOptions {
  token?: string;
  /** No Electron, `net.fetch`: usa o proxy, o PAC e os certificados do sistema. */
  fetch?: FetchLike;
  /** `https://api.github.com`, ou `https://<host>/api/v3` no GitHub Enterprise Server. */
  apiUrl?: string;
  /** `https://api.github.com/graphql`, ou `https://<host>/api/graphql`. */
  graphqlUrl?: string;
  userAgent?: string;
}

export type GitHubErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'rate_limited'
  | 'conflict'
  | 'invalid'
  | 'stale'
  | 'expired'
  | 'denied'
  | 'network'
  | 'server'
  | 'graphql';

export class GitHubError extends Error {
  override readonly name = 'GitHubError';

  constructor(
    message: string,
    readonly kind: GitHubErrorKind,
    readonly status?: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Endereços da API para github.com ou para um GitHub Enterprise Server. */
export function endpointsFor(host = 'github.com'): { webUrl: string; apiUrl: string; graphqlUrl: string } {
  const clean = host.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (clean === 'github.com') {
    return { webUrl: 'https://github.com', apiUrl: 'https://api.github.com', graphqlUrl: 'https://api.github.com/graphql' };
  }
  // GHE.com (dados na região) usa api.<subdomínio>.ghe.com; o Server usa /api/v3.
  if (clean.endsWith('.ghe.com')) {
    return { webUrl: `https://${clean}`, apiUrl: `https://api.${clean}`, graphqlUrl: `https://api.${clean}/graphql` };
  }
  return { webUrl: `https://${clean}`, apiUrl: `https://${clean}/api/v3`, graphqlUrl: `https://${clean}/api/graphql` };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function messageOf(body: unknown): string {
  if (isRecord(body)) {
    const parts = [typeof body.message === 'string' ? body.message : ''];
    if (Array.isArray(body.errors)) {
      for (const error of body.errors) {
        if (isRecord(error) && typeof error.message === 'string') parts.push(error.message);
        else if (isRecord(error) && typeof error.code === 'string') parts.push(`${String(error.field ?? '')} ${error.code}`.trim());
      }
    }
    return parts.filter(Boolean).join(': ');
  }
  return typeof body === 'string' ? body.slice(0, 300) : '';
}

/** Converte uma resposta de erro HTTP num GitHubError com mensagem em português. */
export async function errorFromResponse(response: Response): Promise<GitHubError> {
  const body = await readJson(response);
  const detail = messageOf(body);
  const status = response.status;
  const remaining = response.headers.get('x-ratelimit-remaining');
  if (status === 401) return new GitHubError('o login no GitHub expirou ou o token não vale mais', 'unauthorized', status, body);
  if (status === 429 || (status === 403 && (remaining === '0' || /rate limit/i.test(detail)))) {
    const reset = Number(response.headers.get('x-ratelimit-reset'));
    const when = Number.isFinite(reset) && reset > 0 ? ` até ${new Date(reset * 1000).toLocaleTimeString('pt-BR')}` : '';
    return new GitHubError(`limite de uso da API do GitHub atingido${when}`, 'rate_limited', status, body);
  }
  if (status === 403) return new GitHubError(`sem permissão no GitHub: ${detail}`, 'forbidden', status, body);
  if (status === 404) return new GitHubError(`não encontrado no GitHub (ou sem acesso): ${detail}`, 'not_found', status, body);
  if (status === 409) return new GitHubError(`conflito no GitHub: ${detail}`, 'conflict', status, body);
  if (status === 422) return new GitHubError(`o GitHub recusou o pedido: ${detail}`, 'invalid', status, body);
  if (status >= 500) return new GitHubError(`o GitHub está com problemas (${status})`, 'server', status, body);
  return new GitHubError(`resposta inesperada do GitHub (${status}): ${detail}`, 'invalid', status, body);
}

const GRAPHQL_KINDS: Record<string, GitHubErrorKind> = {
  STALE_DATA: 'stale',
  NOT_FOUND: 'not_found',
  FORBIDDEN: 'forbidden',
  RATE_LIMITED: 'rate_limited',
  UNPROCESSABLE: 'invalid',
};

export class GitHub {
  readonly apiUrl: string;
  readonly graphqlUrl: string;
  readonly #token: string | undefined;
  readonly #fetch: FetchLike;
  readonly #userAgent: string;

  constructor(options: GitHubOptions = {}) {
    this.apiUrl = (options.apiUrl ?? 'https://api.github.com').replace(/\/+$/, '');
    this.graphqlUrl = options.graphqlUrl ?? `${this.apiUrl}/graphql`;
    this.#token = options.token;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#userAgent = options.userAgent ?? 'okfbro';
  }

  get authenticated(): boolean {
    return Boolean(this.#token);
  }

  #url(path: string): string {
    if (/^https?:\/\//.test(path)) {
      // O token só vai para o próprio host da API.
      if (new URL(path).origin !== new URL(this.apiUrl).origin) {
        throw new GitHubError(`endereço fora da API do GitHub: ${path}`, 'invalid');
      }
      return path;
    }
    return `${this.apiUrl}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  #headers(accept = 'application/vnd.github+json', json = false): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: accept,
      'User-Agent': this.#userAgent,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.#token) headers.Authorization = `Bearer ${this.#token}`;
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }

  async #send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.#fetch(url, init);
    } catch (error) {
      const reason = error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : String(error);
      throw new GitHubError(`sem conexão com ${new URL(url).host}: ${reason}`, 'network', undefined, error);
    }
  }

  /** Resposta crua (para downloads). Lança GitHubError se o status não for 2xx. */
  async raw(method: string, path: string, init: { accept?: string; signal?: AbortSignal } = {}): Promise<Response> {
    const url = this.#url(path);
    const response = await this.#send(url, { method, headers: this.#headers(init.accept), signal: init.signal });
    if (!response.ok) throw await errorFromResponse(response);
    return response;
  }

  async rest<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = this.#url(path);
    const response = await this.#send(url, {
      method,
      headers: this.#headers(undefined, body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw await errorFromResponse(response);
    if (response.status === 204) return undefined as T;
    return (await readJson(response)) as T;
  }

  /** Todas as páginas de uma listagem REST, seguindo o cabeçalho Link. */
  async all<T>(path: string, limit = 1000): Promise<T[]> {
    const out: T[] = [];
    let next: string | undefined = this.#url(path);
    while (next && out.length < limit) {
      const response = await this.#send(next, { method: 'GET', headers: this.#headers() });
      if (!response.ok) throw await errorFromResponse(response);
      const page = await readJson(response);
      if (Array.isArray(page)) out.push(...(page as T[]));
      const link = response.headers.get('link') ?? '';
      next = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];
      if (next) next = this.#url(next);
    }
    return out.slice(0, limit);
  }

  async graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await this.#send(this.graphqlUrl, {
      method: 'POST',
      headers: this.#headers('application/json', true),
      body: JSON.stringify({ query, variables }),
    });
    if (!response.ok) throw await errorFromResponse(response);
    const body = await readJson(response);
    if (!isRecord(body)) throw new GitHubError('resposta GraphQL inválida', 'graphql');
    if (Array.isArray(body.errors) && body.errors.length > 0) {
      const first = body.errors[0] as Record<string, unknown>;
      const type = typeof first.type === 'string' ? first.type : '';
      const text = body.errors.map((error) => (isRecord(error) ? String(error.message ?? '') : '')).join('; ');
      throw new GitHubError(`o GitHub recusou: ${text}`, GRAPHQL_KINDS[type] ?? 'graphql', response.status, body.errors);
    }
    return body.data as T;
  }
}
