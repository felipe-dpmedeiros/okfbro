import { Bundle, type BundleSource } from '../bundle.js';
import { comparePaths } from '../paths.js';
import { toInstant, type Instant } from '../time.js';
import type { RulePack, ValidationReport } from './model.js';
import { OkfChecker } from './okf.js';
import { checkOkfbro } from './okfbro.js';

export interface ValidateOptions {
  /** Momento usado para `stale_after`. Padrão: agora. */
  now?: Instant | Date | string;
  /** Pacotes de regras. Padrão: `okf` e `okfbro`. */
  packs?: readonly RulePack[];
}

export async function validateBundle(input: Bundle | BundleSource, options: ValidateOptions = {}): Promise<ValidationReport> {
  const bundle = input instanceof Bundle ? input : await Bundle.open(input);
  const now = toInstant(options.now);
  if (now === null) throw new RangeError(`data inválida para now: ${String(options.now)}`);
  const packs = new Set<RulePack>(options.packs ?? ['okf', 'okfbro']);

  const checker = new OkfChecker(bundle, now);
  await checker.run();
  if (packs.has('okfbro')) await checkOkfbro(bundle, checker.sink, checker.context);

  // X301 (arquivo ilegível) sai sempre: substitui a falha do validador oficial.
  const findings = checker.sink.findings
    .filter((finding) => (finding.code.startsWith('X') ? packs.has('okfbro') || finding.code === 'X301' : packs.has('okf')))
    .sort((a, b) => comparePaths(a.path, b.path));

  return {
    bundle: bundle.label,
    okf_version: checker.context.okfVersion ?? null,
    files_checked: checker.filesChecked,
    errors: findings.filter((finding) => finding.level === 'error').length,
    warnings: findings.filter((finding) => finding.level === 'warning').length,
    info: findings.filter((finding) => finding.level === 'info').length,
    findings,
  };
}

/** Código de saída do validador oficial: 1 com erros (ou avisos, em modo estrito). */
export function exitCodeFor(report: ValidationReport, strict = false): 0 | 1 {
  return report.errors > 0 || (strict && report.warnings > 0) ? 1 : 0;
}
