// Integração com o worker Python de verdade. Pula se o venv de desenvolvimento não existir.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WorkerClient, devWorkerCommand, workerApi } from '../src/index.js';
import type { Progress } from '../src/types.js';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const command = devWorkerCommand(repoRoot);
const available = existsSync(command.command);

describe.skipIf(!available)('worker Python', () => {
  let dir = '';
  let pdf = '';
  let client: WorkerClient;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'okfbro-worker-'));
    pdf = join(dir, 'sistema-x.pdf');
    execFileSync(
      command.command,
      ['-c', 'import sys; from samples import architecture_pdf; open(sys.argv[1], "wb").write(architecture_pdf())', pdf],
      { cwd: join(command.cwd ?? '', 'tests') },
    );
    client = new WorkerClient({ command, idleShutdownMs: 0 });
  });

  afterAll(async () => {
    await client?.dispose();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('converte, audita e desenha a página', async () => {
    const api = workerApi(client);
    const info = await api.info();
    expect(info.engines.basic?.available).toBe(true);

    const inspection = await api.inspectPdf(pdf);
    expect(inspection.pages).toBe(3);
    expect(inspection.document_date).toBe('2026-11-30');

    const progress: Progress[] = [];
    const assets = join(dir, 'assets');
    const result = await api.convert(
      { path: pdf, asset_dir: assets, asset_prefix: 'assets/sistema-x' },
      { onProgress: (p) => progress.push(p) },
    );
    expect(result.markdown).toContain('# Arquitetura do Sistema X');
    expect(result.markdown).toContain('![Figura 1 da página 2](assets/sistema-x/p02-fig1.png)');
    expect(await readdir(assets)).toEqual(['p02-fig1.png']);
    expect(progress.at(-1)).toMatchObject({ done: 6, total: 6 });

    const report = await api.compare({ path: pdf, markdown: result.markdown, ignore_lines: result.removed_lines });
    expect(report.verdict).toBe('ok');
    expect(report.coverage).toBe(1);

    const page = await api.renderPage(pdf, 1, 0.5);
    expect(page.png_base64.startsWith('iVBORw0KGgo')).toBe(true);
  });

  it('devolve o tipo do erro do worker', async () => {
    await expect(workerApi(client).inspectPdf(join(dir, 'nao-existe.pdf'))).rejects.toMatchObject({
      kind: 'file_not_found',
    });
  });
});
