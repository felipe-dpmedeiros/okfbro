import { describe, expect, it } from 'vitest';
import { GitHub, GitHubError, proposalBranchName, publishProposal, type PublishInput } from '../src/index.js';
import { mockFetch, type Route } from './helpers.js';

const repo = { owner: 'acme', name: 'vault' };
const encode = (text: string) => new TextEncoder().encode(text);

const pull = (draft: boolean) => ({
  number: 7,
  html_url: 'https://github.com/acme/vault/pull/7',
  node_id: 'PR_7',
  title: 'Adiciona Sistema X',
  draft,
  state: 'open',
  merged_at: null,
  head: { ref: 'proposals/ana/2026-12-12-sistema-x' },
  base: { ref: 'main' },
});

const commitReply: Route = {
  url: '/graphql',
  query: 'createCommitOnBranch',
  reply: { json: { data: { createCommitOnBranch: { commit: { oid: 'c1', url: 'https://github.com/acme/vault/commit/c1' } } } } },
};

function input(gh: GitHub, extra: Partial<PublishInput> = {}): PublishInput {
  return {
    gh,
    repo,
    baseBranch: 'main',
    baseCommit: 'base0',
    branch: 'proposals/ana/2026-12-12-sistema-x',
    changes: [
      { path: 'arquitetura/sistema-x.md', contents: encode('# Sistema X\n') },
      { path: 'index.md', contents: encode('* [Sistema X](arquitetura/sistema-x.md)\n') },
      { path: 'velho.md' },
    ],
    title: 'Adiciona Sistema X',
    body: 'relatório',
    ...extra,
  };
}

describe('publicar proposta', () => {
  it('cria a branch a partir da padrão, faz um commit único e abre o PR em rascunho', async () => {
    const { fetch, calls } = mockFetch([
      { url: '/git/ref/heads/main', reply: { json: { object: { sha: 'base0' } } } },
      { method: 'POST', url: '/git/refs', reply: { status: 201, json: {} } },
      commitReply,
      { method: 'POST', url: '/pulls', reply: { status: 201, json: pull(true) } },
    ]);
    const result = await publishProposal(input(new GitHub({ token: 't', fetch })));
    expect(result).toMatchObject({
      status: 'published',
      branch: 'proposals/ana/2026-12-12-sistema-x',
      commit: { oid: 'c1' },
      pullRequest: { number: 7, draft: true },
      draftFallback: false,
    });
    expect(calls.map((call) => `${call.method} ${call.url.replace('https://api.github.com', '')}`)).toEqual([
      'GET /repos/acme/vault/git/ref/heads/main',
      'GET /repos/acme/vault/git/ref/heads/proposals/ana/2026-12-12-sistema-x',
      'POST /repos/acme/vault/git/refs',
      'POST /graphql',
      'POST /repos/acme/vault/pulls',
    ]);
    expect(calls[2]?.body).toEqual({ ref: 'refs/heads/proposals/ana/2026-12-12-sistema-x', sha: 'base0' });
    const commit = (calls[3]?.body as { variables: { input: { expectedHeadOid: string; fileChanges: unknown } } }).variables.input;
    expect(commit.expectedHeadOid).toBe('base0');
    expect(commit.fileChanges).toMatchObject({ deletions: [{ path: 'velho.md' }] });
    expect(calls[4]?.body).toMatchObject({ head: 'proposals/ana/2026-12-12-sistema-x', base: 'main', draft: true });
  });

  it('segue quando a padrão andou em outros arquivos', async () => {
    const { fetch, calls } = mockFetch([
      { url: '/git/ref/heads/main', reply: { json: { object: { sha: 'head1' } } } },
      { url: '/compare/base0...head1', reply: { json: { status: 'ahead', ahead_by: 1, behind_by: 0, files: [{ filename: 'processos/y.md' }] } } },
      { method: 'POST', url: '/git/refs', reply: { status: 201, json: {} } },
      commitReply,
      { method: 'POST', url: '/pulls', reply: { status: 201, json: pull(true) } },
    ]);
    const result = await publishProposal(input(new GitHub({ fetch })));
    expect(result.status).toBe('published');
    expect(calls.find((call) => call.url.endsWith('/git/refs'))?.body).toMatchObject({ sha: 'head1' });
  });

  it('pede para atualizar quando os mesmos arquivos mudaram na padrão', async () => {
    const { fetch, calls } = mockFetch([
      { url: '/git/ref/heads/main', reply: { json: { object: { sha: 'head1' } } } },
      { url: '/compare/base0...head1', reply: { json: { status: 'ahead', ahead_by: 1, behind_by: 0, files: [{ filename: 'index.md' }] } } },
    ]);
    const result = await publishProposal(input(new GitHub({ fetch })));
    expect(result).toEqual({ status: 'needs_refresh', head: 'head1', conflicts: ['index.md'], reason: 'os mesmos arquivos mudaram na branch padrão' });
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('escolhe outro nome se a branch já existe e abre PR normal se o plano não tem rascunho', async () => {
    const { fetch, calls } = mockFetch([
      { url: /heads\/main$/, reply: { json: { object: { sha: 'base0' } } } },
      { url: /sistema-x$/, reply: { json: { object: { sha: 'outra' } } } },
      { method: 'POST', url: '/git/refs', reply: { status: 201, json: {} } },
      commitReply,
      {
        method: 'POST',
        url: '/pulls',
        times: 1,
        reply: { status: 422, json: { message: 'Validation Failed', errors: [{ message: 'Draft pull requests are not supported in this repository.' }] } },
      },
      { method: 'POST', url: '/pulls', reply: { status: 201, json: pull(false) } },
    ]);
    const result = await publishProposal(input(new GitHub({ fetch })));
    expect(result).toMatchObject({ status: 'published', branch: 'proposals/ana/2026-12-12-sistema-x-2', draftFallback: true });
    expect(calls.filter((call) => call.url.endsWith('/pulls')).map((call) => (call.body as { draft: boolean }).draft)).toEqual([true, false]);
  });

  it('acrescenta um commit à proposta aberta e avisa se ela mudou no GitHub', async () => {
    const ok = mockFetch([commitReply, { url: '/pulls/7', reply: { json: pull(true) } }]);
    const existing = { branch: 'proposals/ana/2026-12-12-sistema-x', number: 7, headCommit: 'c0' };
    const updated = await publishProposal(input(new GitHub({ fetch: ok.fetch }), { existing }));
    expect(updated).toMatchObject({ status: 'updated', commit: { oid: 'c1' }, pullRequest: { number: 7 } });
    expect((ok.calls[0]?.body as { variables: { input: { expectedHeadOid: string } } }).variables.input.expectedHeadOid).toBe('c0');

    const stale = mockFetch([{ url: '/graphql', reply: { json: { errors: [{ type: 'STALE_DATA', message: 'Expected branch to point to c0' }] } } }]);
    await expect(publishProposal(input(new GitHub({ fetch: stale.fetch }), { existing }))).rejects.toMatchObject({ kind: 'stale' });
  });

  it('não faz nada sem mudanças', async () => {
    const { fetch, calls } = mockFetch([]);
    expect(await publishProposal(input(new GitHub({ fetch }), { changes: [] }))).toEqual({ status: 'nothing_to_publish' });
    expect(calls).toHaveLength(0);
  });

  it('dá nomes de branch previsíveis', () => {
    expect(proposalBranchName('Ana.Souza', 'Atualização: Arquitetura do Sistema X (v3)', new Date('2026-12-12T15:00:00Z'))).toBe(
      'proposals/ana-souza/2026-12-12-atualizacao-arquitetura-do-sistema-x-v3',
    );
    expect(proposalBranchName('ana', '!!!', new Date('2026-12-12T15:00:00Z'))).toBe('proposals/ana/2026-12-12-proposta');
    expect(GitHubError).toBeDefined();
  });
});
