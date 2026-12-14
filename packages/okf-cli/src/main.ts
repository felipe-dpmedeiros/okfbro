import { resolve } from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import {
  exitCodeFor,
  listConcepts,
  parseTimestamp,
  planIndexes,
  planLogCompile,
  RULES,
  TRUST_LABELS,
  validateBundle,
  type Bundle,
  type RulePack,
} from '@okfbro/okf-core';
import { openBundle, removeBundleFile, writeBundleFile } from '@okfbro/okf-core/node';

export interface Io {
  out: (text: string) => void;
  err: (text: string) => void;
}

const defaultIo: Io = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
};

export const HELP = `okfbro: ferramentas para vaults OKF (Open Knowledge Format v0.3)

Uso:
  okfbro validate [pasta] [--json] [--strict] [--now DATA] [--pack okf,okfbro]
  okfbro index    [pasta] [--check | --write] [--subdirs TÍTULO]
  okfbro log      [pasta] [--check | --write]
  okfbro list     [pasta] [--json] [--now DATA]
  okfbro rules    [--json]

validate  Confere o bundle. O pacote okf tem os mesmos códigos do validador
          oficial (E, W, I); o pacote okfbro acrescenta as regras X.
index     Mostra os index.md que mudariam. --write grava; --check sai com 1
          se algum índice estiver desatualizado.
log       Monta os log.md com os fragmentos de .okfbro/changes/. --write grava
          e apaga os fragmentos usados.
list      Lista os conceitos com confiança, status e validade.
rules     Lista as regras.

Saída: 0 sem problemas; 1 com erros (ou avisos com --strict, ou mudanças
pendentes com --check); 2 para uso incorreto.
`;

const LEVEL_NAMES = { error: 'erro', warning: 'aviso', info: 'info' } as const;

class UsageError extends Error {}

function parse<T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, allowPositionals: true, strict: true });
  } catch (cause) {
    throw new UsageError(cause instanceof Error ? cause.message : String(cause));
  }
}

async function bundleAt(positionals: string[]): Promise<{ root: string; bundle: Bundle }> {
  if (positionals.length > 1) throw new UsageError('informe uma pasta só');
  const root = resolve(positionals[0] ?? '.');
  try {
    return { root, bundle: await openBundle(root) };
  } catch (cause) {
    throw new UsageError(cause instanceof Error ? cause.message : String(cause));
  }
}

function nowOption(value: string | undefined): string | undefined {
  if (value !== undefined && parseTimestamp(value) === null) {
    throw new UsageError('--now precisa ser uma data RFC 3339, como 2026-12-12T00:00:00Z');
  }
  return value;
}

async function validate(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parse(args, {
    json: { type: 'boolean' },
    strict: { type: 'boolean' },
    now: { type: 'string' },
    pack: { type: 'string' },
  });
  const packs = (values.pack ?? 'okf,okfbro').split(',').map((pack) => pack.trim()).filter(Boolean);
  for (const pack of packs) {
    if (pack !== 'okf' && pack !== 'okfbro') throw new UsageError(`pacote de regras desconhecido: ${pack}`);
  }
  const now = nowOption(values.now);
  const { bundle } = await bundleAt(positionals);
  const report = await validateBundle(bundle, { packs: packs as RulePack[], ...(now ? { now } : {}) });
  if (values.json) {
    io.out(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    for (const finding of report.findings) {
      const location = finding.line ? `${finding.path}:${finding.line}` : finding.path;
      io.out(`${location}: ${LEVEL_NAMES[finding.level]} ${finding.code} ${finding.message}\n`);
    }
    const verdict = report.errors === 0 ? 'O bundle está conforme.' : 'O bundle não está conforme.';
    io.out(
      `${report.files_checked} arquivos verificados: ${report.errors} erros, ${report.warnings} avisos, ` +
        `${report.info} informações. ${verdict}\n`,
    );
  }
  return exitCodeFor(report, values.strict ?? false);
}

async function index(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parse(args, {
    check: { type: 'boolean' },
    write: { type: 'boolean' },
    subdirs: { type: 'string' },
  });
  if (values.check && values.write) throw new UsageError('use --check ou --write, não os dois');
  const { root, bundle } = await bundleAt(positionals);
  const changes = await planIndexes(bundle, values.subdirs ? { subdirectoriesHeading: values.subdirs } : {});
  const labels = { create: 'criar', update: 'atualizar', unchanged: 'em dia', skipped: 'pulado' } as const;
  let pending = 0;
  for (const change of changes) {
    if (change.status === 'create' || change.status === 'update') pending++;
    io.out(`${labels[change.status]}: ${change.path}${change.reason ? ` (${change.reason})` : ''}\n`);
    if (values.write && (change.status === 'create' || change.status === 'update')) {
      await writeBundleFile(root, change.path, change.content);
    }
  }
  if (values.write) io.out(`${pending} índices gravados.\n`);
  else io.out(`${pending} índices a criar ou atualizar.\n`);
  return values.check && pending > 0 ? 1 : 0;
}

async function log(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parse(args, { check: { type: 'boolean' }, write: { type: 'boolean' } });
  if (values.check && values.write) throw new UsageError('use --check ou --write, não os dois');
  const { root, bundle } = await bundleAt(positionals);
  const plan = await planLogCompile(bundle);
  for (const problem of plan.problems) io.err(`${problem.path}: ${problem.error}\n`);
  for (const write of plan.writes) io.out(`${write.previous === null ? 'criar' : 'atualizar'}: ${write.path}\n`);
  if (values.write) {
    for (const write of plan.writes) await writeBundleFile(root, write.path, write.content);
    for (const path of plan.consumed) await removeBundleFile(root, path);
    io.out(`${plan.consumed.length} fragmentos aplicados em ${plan.writes.length} log.md.\n`);
  } else {
    io.out(`${plan.consumed.length} fragmentos pendentes para ${plan.writes.length} log.md.\n`);
  }
  if (plan.problems.length > 0) return 1;
  return values.check && plan.consumed.length > 0 ? 1 : 0;
}

async function list(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parse(args, { json: { type: 'boolean' }, now: { type: 'string' } });
  const now = nowOption(values.now);
  const { bundle } = await bundleAt(positionals);
  const concepts = await listConcepts(bundle, now ?? new Date());
  if (values.json) {
    io.out(`${JSON.stringify(concepts, null, 2)}\n`);
    return 0;
  }
  for (const concept of concepts) {
    const flags = [TRUST_LABELS[concept.trust.tier], concept.lifecycle.status === 'other' ? String(concept.lifecycle.raw) : concept.lifecycle.status];
    if (concept.freshness.state === 'stale') flags.push('vencido');
    if (concept.freshness.state === 'malformed') flags.push('stale_after ilegível');
    io.out(`${concept.path}  [${concept.type}] ${concept.title}  (${flags.join(', ')})\n`);
  }
  io.out(`${concepts.length} conceitos.\n`);
  return 0;
}

function rules(args: string[], io: Io): number {
  const { values } = parse(args, { json: { type: 'boolean' } });
  if (values.json) {
    io.out(`${JSON.stringify(RULES, null, 2)}\n`);
    return 0;
  }
  for (const rule of RULES) {
    io.out(`${rule.code}  ${LEVEL_NAMES[rule.level].padEnd(5)} ${rule.pack.padEnd(6)} ${rule.title}${rule.section ? ` (§${rule.section})` : ''}\n`);
  }
  return 0;
}

export async function main(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case 'validate':
        return await validate(rest, io);
      case 'index':
        return await index(rest, io);
      case 'log':
        return await log(rest, io);
      case 'list':
        return await list(rest, io);
      case 'rules':
        return rules(rest, io);
      case undefined:
      case '-h':
      case '--help':
      case 'help':
        io.out(HELP);
        return command === undefined ? 2 : 0;
      default:
        throw new UsageError(`comando desconhecido: ${command}`);
    }
  } catch (cause) {
    if (cause instanceof UsageError) {
      io.err(`okfbro: ${cause.message}\n\n${HELP}`);
      return 2;
    }
    throw cause;
  }
}
