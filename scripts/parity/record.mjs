#!/usr/bin/env node
// Grava a saída do validador oficial (validate.py) para cada bundle de teste.
// Uso: node scripts/parity/record.mjs [python]
// O Python precisa do PyYAML. Os arquivos *.expected.json gravados são a
// referência dos testes de paridade, que rodam sem Python.
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../packages/okf-core/test/fixtures/', import.meta.url));
const validator = join(root, 'upstream', 'validate.py');
const python = process.argv[2] ?? 'python3';
export const NOW = '2026-12-12T00:00:00Z';

for (const group of ['upstream', 'parity']) {
  const dir = join(root, group);
  for (const name of readdirSync(dir).sort()) {
    const bundle = join(dir, name);
    if (!statSync(bundle).isDirectory()) continue;
    const run = spawnSync(python, [validator, bundle, '--json', '--now', NOW], { encoding: 'utf8' });
    if (run.status !== 0 && run.status !== 1) {
      console.error(`${group}/${name}: o validador falhou (${run.status})\n${run.stderr}`);
      process.exitCode = 1;
      continue;
    }
    const report = JSON.parse(run.stdout);
    delete report.bundle;
    writeFileSync(join(dir, `${name}.expected.json`), `${JSON.stringify(report, null, 2)}\n`);
    const codes = [...new Set(report.findings.map((finding) => finding.code))].sort().join(' ');
    console.log(`${group}/${name}: ${report.errors} E, ${report.warnings} W, ${report.info} I  ${codes}`);
  }
}
