import { describe, expect, it } from 'vitest';
import { memorySource, validateBundle, type Finding } from '../src/index.js';

const NOW = '2026-12-12T00:00:00Z';
const ROOT = '---\nokf_version: "0.3"\n---\n';
const ROOT_WITH_A = `${ROOT}\n# Note\n\n* [A](a.md)\n`;
const concept = (body = '', extra = '') => `---\ntype: Note\n${extra}---\n${body}`;

async function check(files: Record<string, string | Uint8Array>, packs: Array<'okf' | 'okfbro'> = ['okf', 'okfbro']) {
  return validateBundle(memorySource({ 'index.md': ROOT, ...files }), { now: NOW, packs });
}

const codes = (findings: Finding[]) => findings.map((finding) => `${finding.path}:${finding.line ?? '-'} ${finding.code}`);

describe('diferenças de propósito em relação ao validate.py', () => {
  it('não acusa link em colchetes escapados', async () => {
    const report = await check({ 'a.md': concept('Texto \\[não é link\\](sumiu.md).\n') }, ['okf']);
    expect(codes(report.findings)).toEqual([]);
  });

  it('não lê títulos dentro de blocos de código no log.md', async () => {
    const log = '# Log\n\n## 2026-12-01\n\n```\n## não é data\n```\n';
    const report = await check({ 'log.md': log }, ['okf']);
    expect(codes(report.findings)).toEqual([]);
  });

  it('acusa X301 em vez de parar num arquivo que não é UTF-8', async () => {
    const latin1 = new Uint8Array([0x2d, 0x2d, 0x2d, 0x0a, 0x74, 0x3a, 0xe9, 0x0a, 0x2d, 0x2d, 0x2d, 0x0a]);
    const report = await check({ 'a.md': latin1, 'b.md': concept() }, ['okf']);
    expect(codes(report.findings)).toEqual(['a.md:- X301']);
    expect(report.errors).toBe(1);
    expect(report.files_checked).toBe(3);
  });

  it('confere links no estilo de referência (§6.1)', async () => {
    const report = await check({ 'a.md': concept('Veja [isto][ref].\n\n[ref]: sumiu.md\n') }, ['okf']);
    expect(codes(report.findings)).toEqual(['a.md:6 W115']);
  });

  it('lê o YAML como 1.2: yes e on são texto', async () => {
    const report = await check({ 'a.md': concept('', 'title: yes\ndescription: on\n') }, ['okf']);
    expect(codes(report.findings)).toEqual([]);
  });

  it('aponta a outra caixa quando o link só difere em maiúsculas', async () => {
    const report = await check({ 'a.md': concept('[b](B.md)\n'), 'b.md': concept() }, ['okf']);
    expect(report.findings[0]?.code).toBe('W115');
    expect(report.findings[0]?.message).toContain('"b.md"');
  });
});

describe('pacote okfbro', () => {
  it('acusa imagem quebrada e wikilink no corpo', async () => {
    const report = await check(
      { 'index.md': ROOT_WITH_A, 'a.md': concept('![arquitetura](assets/a/p07-fig1.png)\n\nVeja [[Sistema X]].\n') },
      ['okfbro'],
    );
    expect(codes(report.findings)).toEqual(['a.md:4 X302', 'a.md:6 X307']);
  });

  it('aceita imagem que existe', async () => {
    const report = await check({ 'index.md': ROOT_WITH_A, 'a.md': concept('![x](assets/x.png)\n'), 'assets/x.png': 'png' }, ['okfbro']);
    expect(codes(report.findings)).toEqual([]);
  });

  it('confere o índice: entrada quebrada, conceito fora do índice e pasta sem índice', async () => {
    const report = await check(
      {
        'index.md': `${ROOT}\n# Note\n\n* [A](a.md)\n* [Sumiu](sumiu.md)\n`,
        'a.md': concept(),
        'b.md': concept(),
        'docs/c.md': concept(),
      },
      ['okfbro'],
    );
    expect(codes(report.findings)).toEqual(['docs:- X305', 'index.md:8 X303', 'index.md:- X304', 'index.md:- X304']);
    expect(report.findings.filter((finding) => finding.code === 'X304').map((finding) => finding.message)).toEqual([
      'o conceito b.md não aparece neste índice (§8)',
      'a subpasta docs/ não aparece neste índice (§8)',
    ]);
  });

  it('acusa caminhos que só diferem em maiúsculas, títulos repetidos e nomes quase iguais', async () => {
    const report = await check(
      {
        'Docs/x.md': concept(),
        'docs/a.md': concept('', 'title: Visão geral\n'),
        'docs/b.md': concept('', 'title: visão  geral\n'),
        'docs/relatorio-final.md': concept(),
        'docs/Relatório_Final.md': concept(),
      },
      ['okfbro'],
    );
    const found = codes(report.findings);
    expect(found).toContain('Docs:- X306');
    expect(found).toContain('docs/b.md:1 X308');
    expect(found).toContain('docs/relatorio-final.md:- X309');
  });

  it('acusa conceito fora do índice da raiz', async () => {
    const report = await check({ 'a.md': concept() }, ['okfbro']);
    expect(codes(report.findings)).toEqual(['index.md:- X304']);
  });
});

describe('opções', () => {
  it('rejeita now inválido', async () => {
    await expect(validateBundle(memorySource({}), { now: 'ontem' })).rejects.toThrow(RangeError);
  });

  it('usa now para stale_after', async () => {
    const files = { 'a.md': concept('', 'stale_after: "2026-12-12"\n') };
    const before = await validateBundle(memorySource({ 'index.md': ROOT, ...files }), { now: '2026-12-11T23:59:59Z', packs: ['okf'] });
    const after = await validateBundle(memorySource({ 'index.md': ROOT, ...files }), { now: '2026-12-12T00:00:00Z', packs: ['okf'] });
    expect(codes(before.findings)).toEqual([]);
    expect(codes(after.findings)).toEqual(['a.md:1 I201']);
  });
});
