import { cp, mkdtemp, readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { main } from '../src/main.js';

const fixtures = fileURLToPath(new URL('../../okf-core/test/fixtures/', import.meta.url));
const NOW = '2026-12-12T00:00:00Z';

async function run(...argv: string[]) {
  let out = '';
  let err = '';
  const code = await main(argv, { out: (text) => (out += text), err: (text) => (err += text) });
  return { code, out, err };
}

const temps: string[] = [];
async function copyOf(group: string, name: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'okfbro-test-'));
  temps.push(dir);
  await cp(join(fixtures, group, name), dir, { recursive: true });
  return dir;
}

afterEach(async () => {
  while (temps.length > 0) await rm(temps.pop() ?? '', { recursive: true, force: true });
});

describe('okfbro validate', () => {
  it('aprova um bundle oficial', async () => {
    const result = await run('validate', join(fixtures, 'upstream', 'acme_retail'), '--now', NOW);
    expect(result.code).toBe(0);
    expect(result.out).toContain('17 arquivos verificados: 0 erros, 0 avisos, 0 informações. O bundle está conforme.');
  });

  it('dá JSON no formato do validador oficial e sai com 1 quando há erros', async () => {
    const result = await run('validate', join(fixtures, 'parity', 'v03'), '--json', '--pack', 'okf', '--now', NOW);
    expect(result.code).toBe(1);
    const report = JSON.parse(result.out);
    expect(Object.keys(report)).toEqual(['bundle', 'okf_version', 'files_checked', 'errors', 'warnings', 'info', 'findings']);
    expect(report.errors).toBe(9);
    expect(Object.keys(report.findings[0])).toEqual(['path', 'line', 'level', 'code', 'message']);
  });

  it('sai com 1 por avisos só com --strict', async () => {
    const bundle = join(fixtures, 'parity', 'v02');
    expect((await run('validate', bundle, '--pack', 'okf', '--now', NOW)).code).toBe(0);
    expect((await run('validate', bundle, '--pack', 'okf', '--now', NOW, '--strict')).code).toBe(1);
  });

  it('sai com 2 em uso incorreto', async () => {
    expect((await run('validate', '--now', 'ontem')).code).toBe(2);
    expect((await run('validate', '--pack', 'outro')).code).toBe(2);
    expect((await run('validate', '/caminho/que/nao/existe')).code).toBe(2);
    expect((await run('validate', '--desconhecida')).code).toBe(2);
    expect((await run('comando')).code).toBe(2);
    expect((await run()).code).toBe(2);
    expect((await run('--help')).code).toBe(0);
  });
});

describe('okfbro index', () => {
  it('--check acusa índices desatualizados e --write os corrige', async () => {
    const dir = await copyOf('upstream', 'acme_retail');
    expect((await run('index', dir, '--check')).code).toBe(1);
    const written = await run('index', dir, '--write');
    expect(written.out).toContain('6 índices gravados.');
    expect((await run('index', dir, '--check')).code).toBe(0);
    const root = await readFile(join(dir, 'index.md'), 'utf8');
    expect(root.startsWith('---\nokf_version: "0.3"\ntitle: Acme Retail\n')).toBe(true);
    expect(root).toContain('* [attesters](attesters/index.md) - Deterministic verification code for computation receipts.');
    const validation = await run('validate', dir, '--now', NOW);
    expect(validation.code).toBe(0);
    expect(validation.out).toContain('0 erros, 0 avisos, 0 informações');
  });
});

describe('okfbro log', () => {
  it('aplica fragmentos e apaga os usados', async () => {
    const dir = await copyOf('upstream', 'acme_retail');
    await mkdir(join(dir, '.okfbro', 'changes'), { recursive: true });
    await writeFile(join(dir, '.okfbro', 'changes', '20261212T120000Z-teste.md'), '---\ndate: "2026-12-12"\nkind: Update\n---\nTeste do OKFBro.\n');
    expect((await run('log', dir, '--check')).code).toBe(1);
    const written = await run('log', dir, '--write');
    expect(written.out).toContain('1 fragmentos aplicados em 1 log.md.');
    expect(await readdir(join(dir, '.okfbro', 'changes'))).toEqual([]);
    const log = await readFile(join(dir, 'log.md'), 'utf8');
    expect(log).toContain('# Bundle history\n\n## 2026-12-12\n\n- **Update**: Teste do OKFBro.\n\n## 2026-10-28\n');
    expect((await run('validate', dir, '--now', NOW, '--pack', 'okf')).code).toBe(0);
  });
});

describe('okfbro list e rules', () => {
  it('lista conceitos e regras', async () => {
    const list = await run('list', join(fixtures, 'upstream', 'acme_retail'), '--json', '--now', NOW);
    const concepts = JSON.parse(list.out);
    expect(concepts.length).toBeGreaterThan(5);
    expect(concepts.find((concept: { id: string }) => concept.id === 'metrics/gross-margin-legacy').lifecycle.status).toBe('deprecated');
    const rules = await run('rules');
    expect(rules.out).toContain('W115');
    expect(rules.out).toContain('X301');
  });
});
