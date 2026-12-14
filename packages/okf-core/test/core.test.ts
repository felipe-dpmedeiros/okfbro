import { describe, expect, it } from 'vitest';
import {
  Bundle,
  compareInstants,
  encodeLinkPath,
  memorySource,
  parseTimestamp,
  splitFrontmatter,
  trustOf,
  lifecycleOf,
  freshnessOf,
  versionTuple,
} from '../src/index.js';
import { percentDecode, splitLines } from '../src/text.js';

describe('splitLines', () => {
  it('segue str.splitlines() do Python', () => {
    expect(splitLines('')).toEqual([]);
    expect(splitLines('\n')).toEqual(['']);
    expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLines('a\r\nb\rc')).toEqual(['a', 'b', 'c']);
    expect(splitLines('a\fb')).toEqual(['a', 'b']);
  });
});

describe('splitFrontmatter', () => {
  it('separa frontmatter e corpo e diz onde o corpo começa', () => {
    const split = splitFrontmatter('---\ntype: Note\n---\nCorpo\n');
    expect(split.state.kind).toBe('ok');
    expect(split.body).toBe('Corpo');
    expect(split.bodyLine).toBe(4);
    expect(split.closed).toBe(true);
  });

  it('dá a linha da chave repetida, também em mapeamentos internos', () => {
    expect(splitFrontmatter('---\ntype: A\ntitle: x\ntitle: y\n---\n').state).toEqual({ kind: 'duplicate', key: 'title', line: 4 });
    expect(splitFrontmatter('---\ntype: A\ng:\n  by: a\n  by: b\n---\n').state).toEqual({ kind: 'duplicate', key: 'by', line: 5 });
  });

  it('marca blocos que não fecham ou que não são mapeamento', () => {
    expect(splitFrontmatter('---\ntype: A\n').state.kind).toBe('invalid');
    expect(splitFrontmatter('---\n- a\n---\n').state.kind).toBe('invalid');
    expect(splitFrontmatter('---\n---\n').state).toMatchObject({ kind: 'ok', meta: {} });
    expect(splitFrontmatter('# Sem frontmatter\n').state.kind).toBe('absent');
  });

  it('mantém datas como texto (YAML 1.2, schema core)', () => {
    const split = splitFrontmatter('---\nat: 2026-06-30T14:00:00Z\nd: 2026-06-30\n---\n');
    expect(split.state).toMatchObject({ kind: 'ok', meta: { at: '2026-06-30T14:00:00Z', d: '2026-06-30' } });
  });
});

describe('parseTimestamp', () => {
  it('aceita as duas formas da RFC 3339 e recusa o resto', () => {
    expect(parseTimestamp('2026-06-30')).not.toBeNull();
    expect(parseTimestamp('2026-06-30T14:00:00Z')).not.toBeNull();
    expect(parseTimestamp('2026-06-30T14:00:00.123456-03:00')).not.toBeNull();
    for (const bad of ['2026-02-30', '2026-06-30 14:00:00Z', '2026-06-30T24:00:00Z', '2026-06-30T14:00:00', '30/06/2026', 20260630]) {
      expect(parseTimestamp(bad)).toBeNull();
    }
  });

  it('compara instantes com fuso', () => {
    const a = parseTimestamp('2026-06-30T12:00:00-03:00');
    const b = parseTimestamp('2026-06-30T15:00:00Z');
    expect(a && b && compareInstants(a, b)).toBe(0);
    const day = parseTimestamp('2026-06-30');
    expect(day && b && compareInstants(day, b)).toBeLessThan(0);
  });
});

describe('caminhos', () => {
  it('decodifica %XX como o Python', () => {
    expect(percentDecode('my%20concept.md')).toBe('my concept.md');
    expect(percentDecode('a%C3%A7%C3%A3o')).toBe('ação');
    expect(percentDecode('100%')).toBe('100%');
  });

  it('codifica só o que quebra o link e mantém acentos', () => {
    expect(encodeLinkPath('referências/Arquitetura (v3) #1.md')).toBe('referências/Arquitetura%20%28v3%29%20%231.md');
  });

  it('resolve links e campos de caminho pelas regras da §6', async () => {
    const bundle = await Bundle.open(memorySource({ 'a/b.md': '', 'c.md': '', 'a/sub/d.png': '' }));
    const opts = { field: false, rootFallback: false };
    expect(bundle.resolve('a/b.md', '../c.md', opts)).toEqual({ kind: 'found', path: 'c.md' });
    expect(bundle.resolve('a/b.md', '/c.md', opts)).toEqual({ kind: 'found', path: 'c.md' });
    expect(bundle.resolve('a/b.md', 'sub/', opts)).toEqual({ kind: 'found', path: 'a/sub' });
    expect(bundle.resolve('a/b.md', '../../fora.md', opts)).toEqual({ kind: 'external' });
    expect(bundle.resolve('a/b.md', 'https://x.org/y', opts)).toEqual({ kind: 'external' });
    expect(bundle.resolve('a/b.md', 'c.md', { field: true, rootFallback: true })).toEqual({ kind: 'fallback', path: 'c.md' });
    expect(bundle.resolve('a/b.md', 'c.md', { field: true, rootFallback: false })).toEqual({ kind: 'missing', path: 'a/c.md' });
  });

  it('lê versões como o validador oficial', () => {
    expect(versionTuple('0.3')).toEqual([0, 3]);
    expect(versionTuple(0.2)).toEqual([0, 2]);
    expect(versionTuple('v0.3')).toBeNull();
  });
});

describe('confiança, ciclo de vida e validade', () => {
  const generated = { by: 'okfbro/0.1.0', at: '2026-12-01T10:00:00-03:00' };

  it('só conta verificações iguais ou posteriores a generated.at (§5.3)', () => {
    expect(trustOf({ generated }).tier).toBe('unverified');
    expect(trustOf({ generated, verified: { by: 'human:ana', at: '2026-11-30T00:00:00Z' } }).tier).toBe('unverified');
    expect(trustOf({ generated, verified: [{ by: 'team:arq', at: '2026-12-02T00:00:00Z' }] }).tier).toBe('machine-confirmed');
    expect(
      trustOf({
        generated,
        verified: [
          { by: 'process:ci', at: '2026-12-02T00:00:00Z' },
          { by: 'human:ana', at: '2026-12-01T13:00:00Z' },
        ],
      }).tier,
    ).toBe('human-reviewed');
    expect(trustOf({ verified: [{ by: 'human:ana', at: '2020-01-01' }] }).tier).toBe('human-reviewed');
    expect(trustOf({ generated, verified: [{ by: 'human:ana' }] }).tier).toBe('unverified');
  });

  it('lê status e stale_after como um consumidor', () => {
    expect(lifecycleOf({}).status).toBe('stable');
    expect(lifecycleOf({ status: 'archived' })).toMatchObject({ status: 'other', raw: 'archived', current: false });
    expect(lifecycleOf({ status: 'deprecated', superseded_by: '/b.md' }).supersededBy).toBe('/b.md');
    const now = parseTimestamp('2026-12-12T00:00:00Z');
    if (!now) throw new Error('now');
    expect(freshnessOf({}, now)).toEqual({ state: 'none' });
    expect(freshnessOf({ stale_after: '2026-12-12' }, now).state).toBe('stale');
    expect(freshnessOf({ stale_after: '2027-01-01' }, now).state).toBe('fresh');
    expect(freshnessOf({ stale_after: 'logo' }, now).state).toBe('malformed');
  });
});
