import { describe, expect, it } from 'vitest';
import {
  GitHub,
  GitHubError,
  commitOnBranch,
  compareCommits,
  endpointsFor,
  getBranchHead,
  listBranches,
  parseRepo,
  pollDeviceToken,
  requestDeviceCode,
} from '../src/index.js';
import { mockFetch } from './helpers.js';

const repo = { owner: 'acme', name: 'vault' };

async function failure(promise: Promise<unknown>): Promise<GitHubError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(GitHubError);
    return error as GitHubError;
  }
  throw new Error('deveria ter falhado');
}

describe('cliente HTTP', () => {
  it('manda o token e os cabeçalhos da API', async () => {
    const { fetch, calls } = mockFetch([{ url: '/user', reply: { json: { login: 'ana', name: 'Ana' } } }]);
    const gh = new GitHub({ token: 'tkn', fetch });
    await gh.rest('GET', '/user');
    expect(calls[0]?.url).toBe('https://api.github.com/user');
    expect(calls[0]?.headers).toMatchObject({
      Authorization: 'Bearer tkn',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    });
  });

  it('traduz os erros do GitHub', async () => {
    const { fetch } = mockFetch([
      { url: '/erro/401', reply: { status: 401, json: { message: 'Bad credentials' } } },
      { url: '/erro/limite', reply: { status: 403, json: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0' } } },
      { url: '/erro/403', reply: { status: 403, json: { message: 'Resource not accessible by integration' } } },
      { url: '/erro/422', reply: { status: 422, json: { message: 'Validation Failed', errors: [{ message: 'Reference already exists' }] } } },
      { url: '/erro/502', reply: { status: 502, body: 'bad gateway' } },
    ]);
    const gh = new GitHub({ fetch });
    expect((await failure(gh.rest('GET', '/erro/401'))).kind).toBe('unauthorized');
    expect((await failure(gh.rest('GET', '/erro/limite'))).kind).toBe('rate_limited');
    expect((await failure(gh.rest('GET', '/erro/403'))).kind).toBe('forbidden');
    const invalid = await failure(gh.rest('GET', '/erro/422'));
    expect(invalid.kind).toBe('invalid');
    expect(invalid.message).toContain('Reference already exists');
    expect((await failure(gh.rest('GET', '/erro/502'))).kind).toBe('server');
    expect((await failure(gh.rest('GET', '/nada'))).kind).toBe('not_found');
  });

  it('avisa quando não há rede (proxy, DNS, certificado)', async () => {
    const gh = new GitHub({
      fetch: async () => {
        throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND api.github.com') });
      },
    });
    const error = await failure(gh.rest('GET', '/user'));
    expect(error.kind).toBe('network');
    expect(error.message).toContain('ENOTFOUND');
  });

  it('segue a paginação e nunca manda o token para outro host', async () => {
    const { fetch, calls } = mockFetch([
      { url: 'page=2', reply: { json: [{ n: 3 }] } },
      {
        url: '/repos/acme/vault/branches',
        reply: { json: [{ n: 1 }, { n: 2 }], headers: { link: '<https://api.github.com/repos/acme/vault/branches?page=2>; rel="next"' } },
      },
      { url: '/fora', reply: { json: [], headers: { link: '<https://evil.example.com/x>; rel="next"' } } },
    ]);
    const gh = new GitHub({ token: 't', fetch });
    expect(await gh.all('/repos/acme/vault/branches')).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(calls).toHaveLength(2);
    expect((await failure(gh.all('/fora'))).kind).toBe('invalid');
  });

  it('erros do GraphQL viram GitHubError, STALE_DATA vira stale', async () => {
    const { fetch } = mockFetch([
      { url: '/graphql', reply: { json: { errors: [{ type: 'STALE_DATA', message: 'Expected branch to point to abc' }] } } },
    ]);
    const error = await failure(new GitHub({ fetch }).graphql('mutation { x }'));
    expect(error.kind).toBe('stale');
  });

  it('monta os endereços de github.com, GHE.com e Enterprise Server', () => {
    expect(endpointsFor().apiUrl).toBe('https://api.github.com');
    expect(endpointsFor('empresa.ghe.com').apiUrl).toBe('https://api.empresa.ghe.com');
    expect(endpointsFor('https://git.empresa.com.br/')).toEqual({
      webUrl: 'https://git.empresa.com.br',
      apiUrl: 'https://git.empresa.com.br/api/v3',
      graphqlUrl: 'https://git.empresa.com.br/api/graphql',
    });
  });
});

describe('login por device flow', () => {
  const device = { deviceCode: 'dc', userCode: 'ABCD-1234', verificationUri: 'https://github.com/login/device', expiresIn: 900, interval: 5 };

  it('pede o código', async () => {
    const { fetch, calls } = mockFetch([
      {
        url: '/login/device/code',
        reply: { json: { device_code: 'dc', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', expires_in: 900, interval: 5 } },
      },
    ]);
    expect(await requestDeviceCode({ clientId: 'Iv1.abc', fetch })).toEqual(device);
    expect(calls[0]?.body).toEqual({ client_id: 'Iv1.abc' });
  });

  it('espera a confirmação e respeita o slow_down', async () => {
    let attempt = 0;
    const answers = [{ error: 'authorization_pending' }, { error: 'slow_down', interval: 10 }, { access_token: 'ghu_x', token_type: 'bearer', scope: '', expires_in: 28800, refresh_token: 'ghr_y' }];
    const { fetch, calls } = mockFetch([{ url: '/login/oauth/access_token', reply: () => ({ json: answers[attempt++] }) }]);
    const waits: number[] = [];
    const token = await pollDeviceToken({ clientId: 'Iv1.abc', device, fetch, sleep: async (ms) => void waits.push(ms) });
    expect(token).toEqual({ accessToken: 'ghu_x', tokenType: 'bearer', scope: '', expiresIn: 28800, refreshToken: 'ghr_y' });
    expect(waits).toEqual([5000, 5000, 10000]);
    expect(calls[0]?.body).toMatchObject({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: 'dc' });
  });

  it('para quando o código expira ou o login é recusado', async () => {
    const expired = mockFetch([{ url: '/login/oauth/access_token', reply: { json: { error: 'expired_token' } } }]);
    const denied = mockFetch([{ url: '/login/oauth/access_token', reply: { json: { error: 'access_denied' } } }]);
    const sleep = async () => undefined;
    expect((await failure(pollDeviceToken({ clientId: 'c', device, fetch: expired.fetch, sleep }))).kind).toBe('expired');
    expect((await failure(pollDeviceToken({ clientId: 'c', device, fetch: denied.fetch, sleep }))).kind).toBe('denied');
    let clock = 0;
    const pending = mockFetch([{ url: '/login/oauth/access_token', reply: { json: { error: 'authorization_pending' } } }]);
    const late = pollDeviceToken({
      clientId: 'c',
      device: { ...device, expiresIn: 12 },
      fetch: pending.fetch,
      sleep: async (ms) => void (clock += ms),
      now: () => clock,
    });
    expect((await failure(late)).kind).toBe('expired');
  });
});

describe('repositório', () => {
  it('entende os jeitos comuns de escrever o repositório', () => {
    expect(parseRepo('acme/vault')).toEqual(repo);
    expect(parseRepo('https://github.com/acme/vault.git')).toEqual(repo);
    expect(parseRepo('git@github.com:acme/vault.git')).toEqual(repo);
    expect(() => parseRepo('acme')).toThrow(GitHubError);
  });

  it('devolve null para branch que não existe e codifica nomes com barra', async () => {
    const { fetch, calls } = mockFetch([{ url: '/git/ref/heads/main', reply: { json: { object: { sha: 'abc' } } } }]);
    const gh = new GitHub({ fetch });
    expect(await getBranchHead(gh, repo, 'main')).toBe('abc');
    expect(await getBranchHead(gh, repo, 'proposals/ana/x')).toBeNull();
    expect(calls[1]?.url).toBe('https://api.github.com/repos/acme/vault/git/ref/heads/proposals/ana/x');
  });

  it('commit único com conteúdo em base64 e o commit esperado', async () => {
    const { fetch, calls } = mockFetch([
      { url: '/graphql', query: 'createCommitOnBranch', reply: { json: { data: { createCommitOnBranch: { commit: { oid: 'c1', url: 'u' } } } } } },
    ]);
    const result = await commitOnBranch(new GitHub({ fetch }), {
      repo,
      branch: 'proposals/ana/x',
      expectedHeadOid: 'h0',
      headline: 'Adiciona Sistema X',
      additions: [{ path: 'arquitetura/sistema-x.md', contents: new TextEncoder().encode('ação') }],
      deletions: ['velho.md'],
    });
    expect(result).toEqual({ oid: 'c1', url: 'u' });
    const input = (calls[0]?.body as { variables: { input: Record<string, unknown> } }).variables.input;
    expect(input).toEqual({
      branch: { repositoryNameWithOwner: 'acme/vault', branchName: 'proposals/ana/x' },
      message: { headline: 'Adiciona Sistema X' },
      expectedHeadOid: 'h0',
      fileChanges: { additions: [{ path: 'arquitetura/sistema-x.md', contents: 'YcOnw6Nv' }], deletions: [{ path: 'velho.md' }] },
    });
  });

  it('compara commits e junta renomeações', async () => {
    const { fetch } = mockFetch([
      {
        url: '/compare/aaa...bbb',
        reply: { json: { status: 'ahead', ahead_by: 2, behind_by: 0, files: [{ filename: 'b.md', previous_filename: 'a.md' }, { filename: 'index.md' }] } },
      },
    ]);
    expect(await compareCommits(new GitHub({ fetch }), repo, 'aaa', 'bbb')).toEqual({
      status: 'ahead',
      aheadBy: 2,
      behindBy: 0,
      files: ['b.md', 'a.md', 'index.md'],
      truncated: false,
    });
  });

  it('classifica as branches para não confundir antiga e nova', async () => {
    const node = (name: string, date: string, compare: [number, number], pr?: { state: string; isDraft?: boolean }) => ({
      name,
      target: { oid: `${name}-sha`, committedDate: date, author: { name: 'Ana', user: { login: 'ana' } } },
      compare: { aheadBy: compare[0], behindBy: compare[1] },
      associatedPullRequests: { nodes: pr ? [{ number: 1, state: pr.state, isDraft: pr.isDraft ?? false, url: 'u', title: 't' }] : [] },
    });
    const { fetch, calls } = mockFetch([
      {
        url: '/graphql',
        reply: {
          json: {
            data: {
              repository: {
                refs: {
                  pageInfo: { hasNextPage: false, endCursor: null },
                  nodes: [
                    node('main', '2026-12-10T00:00:00Z', [0, 0]),
                    node('legado', '2026-06-01T00:00:00Z', [40, 3]),
                    node('proposals/ana/a', '2026-12-11T00:00:00Z', [0, 1], { state: 'OPEN', isDraft: true }),
                    node('proposals/ana/b', '2026-11-01T00:00:00Z', [5, 0], { state: 'MERGED' }),
                    node('teste', '2026-12-09T00:00:00Z', [1, 2]),
                  ],
                },
              },
            },
          },
        },
      },
    ]);
    const branches = await listBranches(new GitHub({ fetch }), repo, 'main', { now: new Date('2026-12-12T00:00:00Z') });
    expect(branches.map((b) => [b.name, b.category, b.aheadBy, b.behindBy])).toEqual([
      ['main', 'default', 0, 0],
      ['proposals/ana/a', 'open', 1, 0],
      ['teste', 'active', 2, 1],
      ['legado', 'stale', 3, 40],
      ['proposals/ana/b', 'merged', 0, 5],
    ]);
    expect((calls[0]?.body as { variables: Record<string, unknown> }).variables).toMatchObject({ owner: 'acme', name: 'vault', base: 'main' });
  });
});
