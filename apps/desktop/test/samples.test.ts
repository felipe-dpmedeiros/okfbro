// O PDF do teste de fumaça é gerado em TypeScript, para rodar no app empacotado sem o venv.
// Este teste confere que ele é idêntico, byte a byte, ao de `python/worker/tests/samples.py`.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { devWorkerCommand } from '@okfbro/worker-client';
import { describe, expect, it } from 'vitest';
import { architecturePdf, makePdf, writeSampleVault } from '../src/main/core/samples';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const python = devWorkerCommand(repoRoot).command;

describe('arquivos de exemplo do teste de fumaça', () => {
  it.skipIf(!existsSync(python))('gera o mesmo PDF que o samples.py do worker', () => {
    const expected = execFileSync(
      python,
      ['-c', 'import sys; from samples import architecture_pdf; sys.stdout.buffer.write(architecture_pdf())'],
      { cwd: join(repoRoot, 'python', 'worker', 'tests') },
    );
    expect(Buffer.compare(architecturePdf(), expected)).toBe(0);
  });

  it('escapa parênteses e barras e recusa caracteres fora do Windows-1252', () => {
    const pdf = makePdf([[['text', 'F1', 11, 72, 700, 'a (b) \\ c — ç']]]).toString('latin1');
    expect(pdf).toContain('(a \\(b\\) \\\\ c \x97 \xe7) Tj');
    expect(() => makePdf([[['text', 'F1', 11, 72, 700, 'emoji 🙂']]])).toThrow(/Windows-1252/);
  });

  it('cria um vault com o okf_version na raiz', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'okfbro-samples-'));
    try {
      await writeSampleVault(dir);
      expect(await readFile(join(dir, 'index.md'), 'utf8')).toMatch(/^---\nokf_version: "0\.3"\n/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
