/**
 * Paridade com o validador oficial: para cada bundle de teste, o pacote `okf`
 * produz os mesmos achados (arquivo, linha, nível e código), na mesma ordem,
 * que o `validate.py` gravou em `*.expected.json` (scripts/parity/record.mjs).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateBundle, type Finding } from '../src/index.js';
import { directorySource } from '../src/node.js';

const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));
const NOW = '2026-12-12T00:00:00Z';

const cases: Array<[string, string]> = [];
for (const group of ['upstream', 'parity']) {
  for (const name of readdirSync(join(fixtures, group)).sort()) {
    const dir = join(fixtures, group, name);
    if (statSync(dir).isDirectory() && existsSync(`${dir}.expected.json`)) cases.push([group, name]);
  }
}

const key = (finding: Pick<Finding, 'path' | 'line' | 'level' | 'code'>) =>
  `${finding.path}:${finding.line ?? '-'} ${finding.level} ${finding.code}`;

describe('paridade com o validate.py oficial', () => {
  it('tem casos para comparar', () => {
    expect(cases.length).toBeGreaterThanOrEqual(10);
  });

  it.each(cases)('%s/%s', async (group, name) => {
    const expected = JSON.parse(readFileSync(join(fixtures, group, `${name}.expected.json`), 'utf8'));
    const report = await validateBundle(directorySource(join(fixtures, group, name)), { now: NOW, packs: ['okf'] });
    expect(report.findings.map(key)).toEqual(expected.findings.map(key));
    expect(report.files_checked).toBe(expected.files_checked);
    expect(report.okf_version).toEqual(expected.okf_version);
    expect([report.errors, report.warnings, report.info]).toEqual([expected.errors, expected.warnings, expected.info]);
  });

  it('cobre todos os códigos do validador oficial', () => {
    const seen = new Set<string>();
    for (const [group, name] of cases) {
      const expected = JSON.parse(readFileSync(join(fixtures, group, `${name}.expected.json`), 'utf8'));
      for (const finding of expected.findings) seen.add(finding.code);
    }
    const official = [
      'E002', 'E004', 'E005', 'E006', 'E007',
      'W101', 'W102', 'W103', 'W104', 'W105', 'W106', 'W107', 'W108', 'W109', 'W110',
      'W111', 'W112', 'W113', 'W114', 'W115', 'W116', 'W117', 'W118', 'W119', 'W120',
      'W122', 'W123', 'W125', 'W126', 'I201', 'I203', 'I204', 'I205',
    ];
    expect(official.filter((code) => !seen.has(code))).toEqual([]);
  });
});
