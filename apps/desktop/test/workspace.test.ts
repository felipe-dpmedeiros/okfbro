import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GitHub } from '@okfbro/github';
import { makeTarGz, mockFetch, type Call } from '../../../packages/github/test/helpers';
import { Workspace, workspaceDir } from '../src/main/core/workspace';

const repo = { owner: 'acme', name: 'vault' };
const ROOT_INDEX = '---\nokf_version: "0.3"\ntitle: Vault\n---\n\n# Subdirectories\n\n* [arquitetura](arquitetura/index.md) - Arquitetura.\n';
const temps: string[] = [];

afterEach(async () => {
  while (temps.length > 0) await rm(temps.pop() ?? '', { recursive: true, force: true });
});

function tarball(files: Record<string, string>, commit: string): Uint8Array {
  return makeTarGz(
    Object.entries(files).map(([path, data]) => ({ path: `acme-vault-${commit.slice(0, 7)}/${path}`, data })),
    commit,
  );
}

describe('área de trabalho sem Git', () => {
  it('baixa, publica, acrescenta à proposta, atualiza e resolve conflito', async () => {
    const base = await mkdtemp(join(tmpdir(), 'okfbro-ws-'));
    temps.push(base);
    const v1 = 'a'.repeat(40);
    const v2 = 'b'.repeat(40);
    let head = v1;
    const tarballs: Record<string, Uint8Array> = {
      [v1]: tarball(
        {
          'README.md': '# Repo\n',
          'vault/index.md': ROOT_INDEX,
          'vault/arquitetura/index.md': '# Arquitetura\n',
          'vault/arquitetura/a.md': '---\ntype: Reference\ntitle: A\n---\nTexto A.\n',
        },
        v1,
      ),
      [v2]: tarball(
        {
          'README.md': '# Repo\n',
          'vault/index.md': `${ROOT_INDEX}* [processos](processos/index.md) - Processos.\n`,
          'vault/arquitetura/index.md': '# Arquitetura\n',
          'vault/arquitetura/a.md': '---\ntype: Reference\ntitle: A\n---\nTexto A, versão do GitHub.\n',
          'vault/processos/c.md': '---\ntype: Process\ntitle: C\n---\nC.\n',
        },
        v2,
      ),
    };
    const commits: Call[] = [];
    let nextCommit = 1;
    const { fetch } = mockFetch([
      { url: '/git/ref/heads/main', reply: () => ({ json: { object: { sha: head } } }) },
      { url: /\/tarball\/[ab]{40}$/, reply: (call) => ({ body: tarballs[call.url.slice(-40)] }) },
      { method: 'POST', url: '/git/refs', reply: { status: 201, json: {} } },
      {
        url: '/graphql',
        query: 'createCommitOnBranch',
        reply: (call) => {
          commits.push(call);
          return { json: { data: { createCommitOnBranch: { commit: { oid: `c${nextCommit++}`, url: 'u' } } } } };
        },
      },
      {
        method: 'POST',
        url: '/pulls',
        reply: {
          status: 201,
          json: { number: 7, html_url: 'https://github.com/acme/vault/pull/7', node_id: 'PR_7', title: 't', draft: true, state: 'open', head: { ref: 'x' }, base: { ref: 'main' } },
        },
      },
      {
        url: '/pulls/7',
        reply: { json: { number: 7, html_url: 'https://github.com/acme/vault/pull/7', node_id: 'PR_7', title: 't', draft: true, state: 'open', head: { ref: 'x' }, base: { ref: 'main' } } },
      },
    ]);
    const gh = new GitHub({ token: 't', fetch });
    const dir = workspaceDir(base, 'github.com', repo);
    const steps: string[] = [];
    const workspace = await Workspace.download({ gh, repo, host: 'github.com', branch: 'main', vaultPath: 'vault', dir, onProgress: (step) => steps.push(step) });
    expect(steps).toEqual(['lendo a branch main', 'baixando o repositório', 'gravando 4 arquivos']);
    expect(workspace.vaultRoot).toBe(join(dir, 'files', 'vault'));
    expect(await readFile(join(workspace.vaultRoot, 'arquitetura/a.md'), 'utf8')).toContain('Texto A.');
    expect(await workspace.changes()).toEqual({ added: [], modified: [], deleted: [] });

    // Mudanças locais: editar, criar, apagar, e lixo do sistema que nunca entra.
    await writeFile(join(workspace.vaultRoot, 'arquitetura/a.md'), '---\ntype: Reference\ntitle: A\n---\nTexto A editado.\n');
    await writeFile(join(workspace.vaultRoot, 'arquitetura/b.md'), '---\ntype: Reference\ntitle: B\n---\nB.\n');
    await writeFile(join(workspace.vaultRoot, '.DS_Store'), 'lixo');
    await rm(join(workspace.filesDir, 'README.md'));
    expect(await workspace.changes()).toEqual({ added: ['vault/arquitetura/b.md'], modified: ['vault/arquitetura/a.md'], deleted: ['README.md'] });

    const published = await workspace.publish({ gh, login: 'ana', title: 'Arquitetura A e B', body: 'corpo', now: new Date('2026-12-12T12:00:00Z') });
    expect(published).toMatchObject({ status: 'published', branch: 'proposals/ana/2026-12-12-arquitetura-a-e-b' });
    const first = (commits[0]?.body as { variables: { input: { fileChanges: { additions: { path: string }[]; deletions: { path: string }[] } } } }).variables.input;
    expect(first.fileChanges.additions.map((file) => file.path)).toEqual(['vault/arquitetura/a.md', 'vault/arquitetura/b.md']);
    expect(first.fileChanges.deletions).toEqual([{ path: 'README.md' }]);
    expect(workspace.state.proposal).toMatchObject({ number: 7, headCommit: 'c1' });

    // Segundo envio: só o que mudou desde o primeiro, na mesma proposta.
    await writeFile(join(workspace.vaultRoot, 'arquitetura/b.md'), '---\ntype: Reference\ntitle: B\n---\nB revisado.\n');
    const updated = await workspace.publish({ gh, login: 'ana', title: 'Revisa B', body: 'corpo' });
    expect(updated.status).toBe('updated');
    const second = (commits[1]?.body as { variables: { input: { expectedHeadOid: string; fileChanges: { additions: { path: string }[]; deletions: unknown[] } } } }).variables.input;
    expect(second.expectedHeadOid).toBe('c1');
    expect(second.fileChanges.additions.map((file) => file.path)).toEqual(['vault/arquitetura/b.md']);
    expect(second.fileChanges.deletions).toEqual([]);

    // A main andou: a.md mudou dos dois lados (conflito), index.md é gerado, c.md é novo.
    head = v2;
    const reloaded = await Workspace.load(dir);
    expect(reloaded?.state.proposal?.headCommit).toBe('c2');
    const refreshed = await (reloaded as Workspace).refresh(gh);
    expect(refreshed.plan).toEqual({
      takeRemote: ['vault/index.md', 'vault/processos/c.md'],
      deleteLocal: [],
      keepLocal: ['README.md', 'vault/arquitetura/b.md'],
      regenerate: [],
      conflicts: ['vault/arquitetura/a.md'],
    });
    const ws = reloaded as Workspace;
    expect(await readFile(join(ws.vaultRoot, 'processos/c.md'), 'utf8')).toContain('C.');
    await expect(ws.publish({ gh, login: 'ana', title: 'x', body: 'y' })).rejects.toThrow(/conflitos/);

    await ws.resolveConflict('vault/arquitetura/a.md', 'remote');
    expect(await readFile(join(ws.vaultRoot, 'arquitetura/a.md'), 'utf8')).toContain('versão do GitHub');
    expect(ws.state.conflicts).toEqual([]);
    expect(await ws.changes()).toEqual({ added: ['vault/arquitetura/b.md'], modified: [], deleted: ['README.md'] });
  });

  it('avisa quando a pasta do vault não existe no repositório', async () => {
    const base = await mkdtemp(join(tmpdir(), 'okfbro-ws-'));
    temps.push(base);
    const sha = 'c'.repeat(40);
    const { fetch } = mockFetch([
      { url: '/git/ref/heads/main', reply: { json: { object: { sha } } } },
      { url: `/tarball/${sha}`, reply: { body: tarball({ 'index.md': ROOT_INDEX }, sha) } },
    ]);
    await expect(
      Workspace.download({ gh: new GitHub({ fetch }), repo, host: 'github.com', branch: 'main', vaultPath: 'vault', dir: join(base, 'w') }),
    ).rejects.toThrow(/não existe no repositório/);
  });
});
