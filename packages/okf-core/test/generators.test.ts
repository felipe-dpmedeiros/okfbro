import { describe, expect, it } from 'vitest';
import {
  Bundle,
  fragmentFileName,
  insertLogEntries,
  listConcepts,
  memorySource,
  parseFragment,
  planIndexes,
  planLogCompile,
  renderFragment,
  validateBundle,
} from '../src/index.js';

const note = (title: string, description = '', type = 'Reference') =>
  `---\ntype: ${type}\ntitle: ${title}\n${description ? `description: ${description}\n` : ''}---\nCorpo.\n`;

describe('planIndexes', () => {
  const files = {
    'index.md': '---\nokf_version: "0.3"\ntitle: Vault da equipe\n---\n\nApresentação do vault.\n\n# Velho\n\n* [Sumiu](sumiu.md)\n',
    'arquitetura/sistema-x.md': note('Sistema X', 'Arquitetura do Sistema X.'),
    'arquitetura/Sistema [beta].md': note('Sistema [beta]'),
    'arquitetura/glossario.md': note('Glossário', 'Termos.', 'Glossary'),
    'processos/index.md': '# Process\n\n* [Deploy](deploy.md) - Como publicar.\n',
    'processos/deploy.md': note('Deploy', 'Como publicar.', 'Process'),
    'anexos/index.md': '# Anexo\n\n* [script](script.py)\n',
    'anexos/script.py': 'print(1)\n',
    '.okfbro/notas.md': note('Fora do bundle'),
  };

  it('gera índices no formato de referência e mantém o frontmatter e a apresentação', async () => {
    const changes = await planIndexes(await Bundle.open(memorySource(files)));
    const byPath = new Map(changes.map((change) => [change.path, change]));
    expect([...byPath.keys()]).toEqual(['arquitetura/index.md', 'index.md', 'processos/index.md']);
    expect(byPath.get('index.md')?.content).toBe(
      '---\nokf_version: "0.3"\ntitle: Vault da equipe\n---\n\nApresentação do vault.\n\n# Subdirectories\n\n' +
        '* [anexos](anexos/index.md)\n' +
        '* [arquitetura](arquitetura/index.md)\n' +
        '* [processos](processos/index.md) - Como publicar.\n',
    );
    expect(byPath.get('arquitetura/index.md')).toMatchObject({
      status: 'create',
      content:
        '# Glossary\n\n* [Glossário](glossario.md) - Termos.\n\n' +
        '# Reference\n\n* [Sistema \\[beta\\]](Sistema%20%5Bbeta%5D.md)\n* [Sistema X](sistema-x.md) - Arquitetura do Sistema X.\n',
    });
    expect(byPath.get('processos/index.md')?.status).toBe('unchanged');
  });

  it('é estável: depois de gravar, nada muda, e o validador não acusa índice', async () => {
    const first = await planIndexes(await Bundle.open(memorySource(files)));
    const written: Record<string, string> = { ...files };
    for (const change of first) written[change.path] = change.content;
    const second = await planIndexes(await Bundle.open(memorySource(written)));
    expect(second.every((change) => change.status === 'unchanged')).toBe(true);
    const report = await validateBundle(memorySource(written), { now: '2026-12-12T00:00:00Z' });
    expect(report.findings.filter((finding) => finding.code.startsWith('X30'))).toEqual([]);
  });

  it('mantém quebras de linha CRLF do índice atual', async () => {
    const changes = await planIndexes(
      await Bundle.open(memorySource({ 'index.md': '---\r\nokf_version: "0.3"\r\n---\r\n', 'a.md': note('A') })),
    );
    expect(changes[0]?.content).toBe('---\r\nokf_version: "0.3"\r\n---\r\n\r\n# Reference\r\n\r\n* [A](a.md)\r\n');
  });

  it('cria o index.md da raiz com okf_version quando falta', async () => {
    const changes = await planIndexes(await Bundle.open(memorySource({ 'a.md': note('A') })), {
      rootMetadata: { title: 'Vault' },
    });
    expect(changes[0]).toMatchObject({ path: 'index.md', status: 'create' });
    expect(changes[0]?.content.startsWith('---\nokf_version: "0.3"\ntitle: "Vault"\n---\n\n# Reference\n')).toBe(true);
  });
});

describe('log.md por fragmentos', () => {
  it('lê fragmentos e recusa os ruins', () => {
    const ok = parseFragment('.okfbro/changes/x.md', '---\ndate: "2026-12-12"\nscope: /arquitetura\nkind: Update\n---\n- um\n- dois\n');
    expect(ok).toEqual({ path: '.okfbro/changes/x.md', date: '2026-12-12', scope: 'arquitetura', kind: 'Update', entries: ['um', 'dois'] });
    expect(parseFragment('f.md', '---\ndate: ontem\n---\nx\n')).toHaveProperty('error');
    expect(parseFragment('f.md', '---\ndate: "2026-12-12"\nscope: ../fora\n---\nx\n')).toHaveProperty('error');
    expect(parseFragment('f.md', '---\ndate: "2026-12-12"\n---\n\n')).toHaveProperty('error');
  });

  it('insere na seção do dia, cria seções em ordem e mantém o estilo de marcador', () => {
    const log = '# Histórico\n\n## 2026-12-10\n\n- antigo\n\n## 2026-11-01\n\n- mais antigo\n';
    expect(insertLogEntries(log, '2026-12-10', ['novo'])).toBe('# Histórico\n\n## 2026-12-10\n\n- novo\n- antigo\n\n## 2026-11-01\n\n- mais antigo\n');
    expect(insertLogEntries(log, '2026-12-12', ['hoje'])).toBe(
      '# Histórico\n\n## 2026-12-12\n\n- hoje\n\n## 2026-12-10\n\n- antigo\n\n## 2026-11-01\n\n- mais antigo\n',
    );
    expect(insertLogEntries(log, '2026-11-15', ['meio'])).toBe(
      '# Histórico\n\n## 2026-12-10\n\n- antigo\n\n## 2026-11-15\n\n- meio\n\n## 2026-11-01\n\n- mais antigo\n',
    );
    expect(insertLogEntries(log, '2020-01-01', ['velho']).endsWith('- mais antigo\n\n## 2020-01-01\n\n- velho\n')).toBe(true);
    expect(insertLogEntries(null, '2026-12-12', ['primeiro'])).toBe('# Histórico de mudanças\n\n## 2026-12-12\n\n* primeiro\n');
  });

  it('monta os log.md de cada pasta e passa no validador', async () => {
    const files = {
      'index.md': '---\nokf_version: "0.3"\n---\n',
      'log.md': '# Histórico\n\n## 2026-12-01\n\n* **Creation**: vault criado.\n',
      [fragmentFileName(new Date('2026-12-12T13:00:00Z'), 'Sistema X atualizado')]: renderFragment({
        date: '2026-12-12',
        kind: 'Update',
        text: 'Atualizado o [Sistema X](arquitetura/sistema-x.md).',
      }),
      [fragmentFileName(new Date('2026-12-12T14:00:00Z'), 'glossário')]: renderFragment({ date: '2026-12-12', kind: 'Creation', text: 'Glossário criado.' }),
      [fragmentFileName(new Date('2026-12-12T15:00:00Z'), 'arq')]: renderFragment({ date: '2026-12-12', scope: 'arquitetura', text: 'Pasta nova.' }),
      '.okfbro/changes/ruim.md': 'sem frontmatter\n',
      'arquitetura/sistema-x.md': note('Sistema X'),
    };
    expect(Object.keys(files)).toContain('.okfbro/changes/20261212T130000Z-sistema-x-atualizado.md');
    const plan = await planLogCompile(await Bundle.open(memorySource(files)));
    expect(plan.problems.map((problem) => problem.path)).toEqual(['.okfbro/changes/ruim.md']);
    expect(plan.consumed).toHaveLength(3);
    const root = plan.writes.find((write) => write.path === 'log.md');
    expect(root?.content).toBe(
      '# Histórico\n\n## 2026-12-12\n\n* **Creation**: Glossário criado.\n* **Update**: Atualizado o [Sistema X](arquitetura/sistema-x.md).\n\n' +
        '## 2026-12-01\n\n* **Creation**: vault criado.\n',
    );
    const sub = plan.writes.find((write) => write.path === 'arquitetura/log.md');
    expect(sub?.previous).toBeNull();
    const written: Record<string, string> = { ...files };
    for (const write of plan.writes) written[write.path] = write.content;
    const report = await validateBundle(memorySource(written), { now: '2026-12-12T00:00:00Z', packs: ['okf'] });
    expect(report.findings.filter((finding) => finding.path.endsWith('log.md'))).toEqual([]);
  });
});

describe('listConcepts', () => {
  it('resume conceitos com fontes do OKFBro', async () => {
    const text = `---
type: Reference
title: Arquitetura do Sistema X
tags: "arquitetura, sistema-x"
status: draft
generated: { by: "okfbro/0.1.0", at: "2026-12-12T10:00:00-03:00" }
sources:
  - id: sistema-x-pdf
    resource: /references/originais/sistema-x-arquitetura-v3.pdf
    last_modified: "2026-11-30"
    x-okfbro-sha256: "sha256:abc"
    x-okfbro-pages: 42
---
Corpo.
`;
    const [summary] = await listConcepts(await Bundle.open(memorySource({ 'arquitetura/sistema-x.md': text, 'README.md': '# x\n' })), '2026-12-12T00:00:00Z');
    expect(summary).toMatchObject({
      id: 'arquitetura/sistema-x',
      tags: ['arquitetura, sistema-x'],
      lifecycle: { status: 'draft' },
      trust: { tier: 'unverified', generatedBy: 'okfbro/0.1.0' },
      sources: [{ id: 'sistema-x-pdf', lastModified: '2026-11-30', extensions: { 'x-okfbro-sha256': 'sha256:abc', 'x-okfbro-pages': 42 } }],
    });
  });
});
