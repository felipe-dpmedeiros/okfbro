import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanRelative, inside, localTimestamp } from '../src/main/core/files';
import { chooseSlug, rewriteAssetPrefix, saveConversion, type StagedConversion } from '../src/main/core/importer';
import { buildPullRequestBody, readSourceRecord } from '../src/main/core/report';
import { scanVault, writeGenerated } from '../src/main/core/vault';

const fixture = fileURLToPath(new URL('../../../packages/okf-core/test/fixtures/upstream/acme_retail', import.meta.url));
const NOW = new Date('2026-12-12T13:00:00Z');
const temps: string[] = [];

afterEach(async () => {
  while (temps.length > 0) await rm(temps.pop() ?? '', { recursive: true, force: true });
});

async function temp(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'okfbro-desktop-'));
  temps.push(dir);
  return dir;
}

async function staged(root: string, work: string, title: string): Promise<StagedConversion> {
  const slug = await chooseSlug(root, 'arquitetura', title);
  const assetsDir = join(work, slug, 'assets');
  await mkdir(assetsDir, { recursive: true });
  await writeFile(join(assetsDir, 'p02-fig1.png'), new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  const sourcePath = join(work, `${slug}.pdf`);
  await writeFile(sourcePath, '%PDF-1.4 falso');
  const markdown = `# ${title}\n\nO Sistema X recebe pedidos.\n\n![Figura 1 da página 2](assets/${slug}/p02-fig1.png)\n\n> **Descrição da figura (página 2):** PENDENTE: descreva.\n`;
  return {
    id: 'sessao',
    dir: work,
    assetsDir,
    sourcePath,
    info: {
      path: sourcePath,
      name: 'Arquitetura Sistema X v3 FINAL (1).pdf',
      kind: 'pdf',
      bytes: 14,
      sha256: 'sha256:abc123',
      pages: 3,
      title,
      documentDate: '2026-11-30',
      pagesWithoutText: [],
      duplicateOf: null,
    },
    slug,
    result: {
      engine: 'basic',
      markdown,
      sourcemap: [{ lines: [1, 1], pages: [1], kind: 'heading' }],
      figures: [{ file: 'p02-fig1.png', page: 2 }],
      warnings: [],
      removed_lines: [],
      title,
      document_date: '2026-11-30',
      sha256: 'sha256:abc123',
      pages: 3,
      stats: {},
    },
    pages: ['O Sistema X recebe pedidos.'],
    audit: {
      verdict: 'ok',
      coverage: 1,
      invented_ratio: 0,
      source_tokens: 5,
      markdown_tokens: 5,
      pages: [],
      missing_spans: [],
      invented_spans: [],
      invented_numbers: [],
      missing_numbers: [],
      thresholds: { coverage: 0.97, invented: 0.03 },
    },
    workerVersion: '0.1.0',
  };
}

describe('importar documento convertido', () => {
  it('grava conceito, figuras, original, registros e log, e o vault continua válido', async () => {
    const root = await temp();
    const work = await temp();
    const library = await temp();
    await cp(fixture, root, { recursive: true });
    const conversion = await staged(root, work, 'Arquitetura do Sistema X');
    expect(conversion.slug).toBe('arquitetura-do-sistema-x');

    const saved = await saveConversion({
      root,
      staged: conversion,
      request: {
        sessionId: 'sessao',
        folder: 'arquitetura',
        type: 'Reference',
        title: 'Arquitetura do Sistema X',
        description: 'Visão de arquitetura do Sistema X, convertida do documento oficial.',
        tags: ['arquitetura', ' sistema-x ', ''],
        documentDate: null,
        markdown: conversion.result.markdown.replace('recebe pedidos.', 'recebe pedidos dos canais digitais.'),
        storeSource: true,
      },
      sourcesDir: 'references/originais',
      libraryDir: library,
      appVersion: '0.1.0',
      now: NOW,
    });
    expect(saved.conceptPath).toBe('arquitetura/arquitetura-do-sistema-x.md');
    expect(saved.id).toMatch(/^doc_[0-9A-Z]{26}$/);

    const concept = await readFile(join(root, saved.conceptPath), 'utf8');
    expect(concept).toContain('type: Reference\ntitle: Arquitetura do Sistema X\n');
    expect(concept).toContain('tags: [arquitetura, sistema-x]\nstatus: draft\n');
    expect(concept).toContain(`generated:\n  by: okfbro/0.1.0\n  at: "${localTimestamp(NOW)}"\n`);
    expect(concept).toContain('    resource: /references/originais/arquitetura-do-sistema-x.pdf\n');
    expect(concept).toContain('    last_modified: "2026-11-30"\n');
    expect(concept).toContain('    x-okfbro-filename: Arquitetura Sistema X v3 FINAL (1).pdf\n');
    expect(concept).toContain('    x-okfbro-converter: okfbro-basic/0.1.0\n');
    expect(concept).toContain('recebe pedidos dos canais digitais.');

    expect(await readdir(join(root, 'arquitetura/assets/arquitetura-do-sistema-x'))).toEqual(['p02-fig1.png']);
    expect(await readFile(join(root, 'references/originais/arquitetura-do-sistema-x.pdf'), 'utf8')).toBe('%PDF-1.4 falso');
    expect(await readdir(join(library, 'sha256', 'ab'))).toEqual(['abc123.pdf']);
    expect(await readFile(join(root, `.okfbro/base/${saved.id}.md`), 'utf8')).toBe(conversion.result.markdown);
    const record = readSourceRecord(await readFile(join(root, `.okfbro/sources/${saved.id}.yaml`), 'utf8'));
    expect(record).toEqual({
      concept: 'arquitetura/arquitetura-do-sistema-x.md',
      filename: 'Arquitetura Sistema X v3 FINAL (1).pdf',
      documentDate: '2026-11-30',
      sha256: 'sha256:abc123',
      verdict: 'ok',
      coverage: 1,
    });

    const before = await scanVault(root, { label: 'acme', workspace: false, now: NOW });
    expect(before.generated.fragments).toBe(1);
    expect(before.generated.indexes.map((change) => change.path)).toContain('arquitetura/index.md');

    const touched = await writeGenerated(root);
    expect(touched).toEqual(expect.arrayContaining(['log.md', 'index.md', 'arquitetura/index.md']));
    expect(await readdir(join(root, '.okfbro/changes'))).toEqual([]);
    const log = await readFile(join(root, 'log.md'), 'utf8');
    expect(log).toContain(
      '## 2026-12-12\n\n- **Adicionado**: [Arquitetura do Sistema X](arquitetura/arquitetura-do-sistema-x.md), convertido de "Arquitetura Sistema X v3 FINAL (1).pdf" (documento de 2026-11-30).\n\n## 2026-10-28',
    );
    expect(await readFile(join(root, 'arquitetura/index.md'), 'utf8')).toContain(
      '* [Arquitetura do Sistema X](arquitetura-do-sistema-x.md) - Visão de arquitetura do Sistema X, convertida do documento oficial.',
    );

    const after = await scanVault(root, { label: 'acme', workspace: false, now: NOW });
    expect(after.counts.errors).toBe(0);
    expect(after.findings.filter((finding) => finding.level !== 'info')).toEqual([]);
    expect(after.generated).toEqual({ indexes: [], logs: [], fragments: 0, problems: [] });
    const row = after.concepts.find((concept) => concept.path === saved.conceptPath);
    expect(row).toMatchObject({ type: 'Reference', status: 'Rascunho', sourceDate: '2026-11-30', sha256: 'sha256:abc123' });
    expect(after.folders).toContain('arquitetura');
    expect(after.types).toContain('Reference');

    // O mesmo título de novo na mesma pasta ganha outro nome, e as figuras acompanham.
    const second = await staged(root, await temp(), 'Arquitetura do Sistema X');
    expect(second.slug).toBe('arquitetura-do-sistema-x-2');
  });

  it('troca o prefixo das figuras quando o nome muda e recusa caminhos fora do vault', () => {
    expect(rewriteAssetPrefix('![a](assets/x/p1.png) [b](assets/x-2/y)', 'x', 'novo')).toBe('![a](assets/novo/p1.png) [b](assets/x-2/y)');
    expect(cleanRelative('\\pasta\\sub/./')).toBe('pasta/sub');
    expect(() => cleanRelative('a/../../b')).toThrow();
    expect(() => inside('/vault', '../fora')).toThrow();
  });

  it('monta o corpo do PR com mudanças, fontes e validação', () => {
    const body = buildPullRequestBody({
      description: 'Conversão do documento de arquitetura.',
      changes: { added: ['arquitetura/sistema-x.md'], modified: ['index.md'], deleted: [] },
      sources: [
        { concept: 'arquitetura/sistema-x.md', filename: 'Sistema X.pdf', documentDate: '2026-11-30', sha256: 'sha256:abcdef1234567890', verdict: 'revisar', coverage: 0.9512 },
      ],
      validation: { errors: 0, warnings: 2 },
      appVersion: '0.1.0',
    });
    expect(body).toContain('- Adicionado: `arquitetura/sistema-x.md`\n- Alterado: `index.md`');
    expect(body).toContain('| `arquitetura/sistema-x.md` | Sistema X.pdf | 2026-11-30 | revisar (95.1% do texto) | `abcdef123456` |');
    expect(body).toContain('0 erros, 2 avisos');
  });

  it('marca o conversor com a versão do OCR quando alguma página foi lida por OCR', async () => {
    const root = await temp();
    const work = await temp();
    const library = await temp();
    await cp(fixture, root, { recursive: true });
    const conversion = await staged(root, work, 'Digitalizado');
    conversion.result.ocr = {
      engine: 'rapidocr',
      version: '3.10.1',
      model: 'PP-OCRv6 small, multilíngue (pt)',
      language: 'pt',
      dpi: 200,
      pages: [{ page: 1, lines: 2, confidence: 0.99, text: 'Visão geral' }],
    };
    const saved = await saveConversion({
      root,
      staged: conversion,
      request: {
        sessionId: 'sessao',
        folder: 'arquitetura',
        type: 'Reference',
        title: 'Digitalizado',
        description: 'Documento digitalizado, lido por OCR.',
        tags: [],
        documentDate: null,
        markdown: conversion.result.markdown,
        storeSource: true,
      },
      sourcesDir: 'references/originais',
      libraryDir: library,
      appVersion: '0.1.0',
      now: NOW,
    });
    const concept = await readFile(join(root, saved.conceptPath), 'utf8');
    expect(concept).toContain('    x-okfbro-converter: okfbro-basic+rapidocr-3.10.1/0.1.0\n');
  });
});
