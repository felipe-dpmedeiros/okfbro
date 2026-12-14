import { describe, expect, it } from 'vitest';
import { diffManifests, gitBlobSha, manifestOf, planRefresh, readTarGz, snapshotFromTarball, unsafePathReason } from '../src/index.js';
import { makeTarGz } from './helpers.js';

const encode = (text: string) => new TextEncoder().encode(text);
const decode = (data: Uint8Array | undefined) => new TextDecoder().decode(data);
const COMMIT = 'd'.repeat(40);

describe('snapshot do repositório', () => {
  it('calcula o mesmo hash de blob que o Git', () => {
    expect(gitBlobSha(new Uint8Array())).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(gitBlobSha(encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });

  it('lê o .tar.gz do GitHub: commit, nomes longos e acentos', () => {
    const longPath = `acme-vault-${'d'.repeat(7)}/${'pasta-com-nome-bem-comprido/'.repeat(4)}conceito.md`;
    const gnuPath = `acme-vault-${'d'.repeat(7)}/${'outra-pasta-de-nome-longo/'.repeat(4)}gnu.md`;
    const tar = makeTarGz(
      [
        { path: 'acme-vault-ddddddd/', type: 'directory' },
        { path: 'acme-vault-ddddddd/index.md', data: '# Índice\n' },
        { path: 'acme-vault-ddddddd/arquitetura/ação.md', data: 'conteúdo' },
        { path: longPath, data: 'longo' },
        { path: gnuPath, data: 'gnu', gnuLongName: true },
        { path: 'acme-vault-ddddddd/atalho.md', type: 'symlink', linkname: 'index.md' },
        { path: 'acme-vault-ddddddd/con.md', data: 'nome reservado no Windows' },
      ],
      COMMIT,
    );
    const contents = readTarGz(tar);
    expect(contents.comment).toBe(COMMIT);
    const snapshot = snapshotFromTarball(tar);
    expect(snapshot.commit).toBe(COMMIT);
    expect([...snapshot.files.keys()]).toEqual([
      'index.md',
      'arquitetura/ação.md',
      longPath.slice(longPath.indexOf('/') + 1),
      gnuPath.slice(gnuPath.indexOf('/') + 1),
    ]);
    expect(decode(snapshot.files.get('arquitetura/ação.md'))).toBe('conteúdo');
    expect(snapshot.skipped).toEqual([
      { path: 'atalho.md', reason: 'link simbólico' },
      { path: 'con.md', reason: 'nome reservado no Windows' },
    ]);
  });

  it('recusa caminhos perigosos', () => {
    expect(unsafePathReason('../fora.md')).toBeDefined();
    expect(unsafePathReason('/etc/passwd')).toBeDefined();
    expect(unsafePathReason('a/b:c.md')).toBeDefined();
    expect(unsafePathReason('pasta./x.md')).toBeDefined();
    expect(unsafePathReason('.github/workflows/okf.yml')).toBeUndefined();
  });

  it('acusa tar corrompido', () => {
    const tar = makeTarGz([{ path: 'r/a.md', data: 'x' }]);
    const raw = readTarGz(tar);
    expect(raw.entries).toHaveLength(1);
    expect(() => readTarGz(new Uint8Array([1, 2, 3]))).toThrow();
  });

  it('compara manifestos', () => {
    const base = manifestOf(new Map([['a.md', encode('a')], ['b.md', encode('b')], ['c.md', encode('c')]]));
    const now = manifestOf(new Map([['a.md', encode('a')], ['b.md', encode('B')], ['d.md', encode('d')]]));
    expect(diffManifests(base, now)).toEqual({ added: ['d.md'], modified: ['b.md'], deleted: ['c.md'] });
  });

  it('atualiza a área de trabalho com merge de 3 vias por arquivo', () => {
    const base = { 'a.md': '1', 'b.md': '1', 'c.md': '1', 'd.md': '1', 'index.md': '1', 'e.md': '1' };
    const local = { 'a.md': '1', 'b.md': '2', 'c.md': '2', 'd.md': '1', 'index.md': '2', 'novo.md': '1', 'e.md': '5' };
    const remote = { 'a.md': '3', 'b.md': '1', 'c.md': '3', 'index.md': '3', 'remoto.md': '1', 'e.md': '5' };
    const plan = planRefresh(base, local, remote, (path) => path.endsWith('index.md'));
    expect(plan).toEqual({
      takeRemote: ['a.md', 'index.md', 'remoto.md'],
      deleteLocal: ['d.md'],
      keepLocal: ['b.md', 'novo.md'],
      regenerate: ['index.md'],
      conflicts: ['c.md'],
    });
  });
});
