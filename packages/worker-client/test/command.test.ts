// Contrato com o empacotamento: o app empacotado procura o Python em resources/python
// (montado por apps/desktop/scripts/prepare-python.py) e o abre isolado, com -I.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bundledWorkerCommand, resolveWorkerCommand } from '../src/index.js';

describe('comando do worker', () => {
  let dir = '';
  let override: string | undefined;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'okfbro-command-'));
    override = process.env.OKFBRO_PYTHON;
    delete process.env.OKFBRO_PYTHON;
  });

  afterEach(async () => {
    if (override === undefined) delete process.env.OKFBRO_PYTHON;
    else process.env.OKFBRO_PYTHON = override;
    await rm(dir, { recursive: true, force: true });
  });

  it('usa o Python de resources/python, isolado com -I', () => {
    const python =
      process.platform === 'win32' ? join(dir, 'python', 'python.exe') : join(dir, 'python', 'bin', 'python3');
    expect(bundledWorkerCommand(dir)).toEqual({
      command: python,
      args: ['-I', '-m', 'okfbro_worker'],
      cwd: join(dir, 'python'),
    });
  });

  it('só escolhe o Python embutido quando o executável existe', async () => {
    const resources = join(dir, 'resources');
    expect(resolveWorkerCommand({ resourcesPath: resources })).toBeUndefined();
    const python = bundledWorkerCommand(resources).command;
    await mkdir(dirname(python), { recursive: true });
    await writeFile(python, '');
    expect(resolveWorkerCommand({ resourcesPath: resources })?.command).toBe(python);
  });

  it('no app empacotado ignora OKFBRO_PYTHON, que só vale em desenvolvimento', async () => {
    process.env.OKFBRO_PYTHON = join(dir, 'outro-python');
    const resources = join(dir, 'resources');
    const python = bundledWorkerCommand(resources).command;
    await mkdir(dirname(python), { recursive: true });
    await writeFile(python, '');
    expect(resolveWorkerCommand({ resourcesPath: resources })?.command).toBe(python);
  });
});
