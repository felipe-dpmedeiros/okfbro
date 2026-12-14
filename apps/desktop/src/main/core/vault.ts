/** Ler um vault: validação, conceitos, pastas, tipos e o que falta gerar. */
import {
  TRUST_LABELS,
  dirnameOf,
  isDotPath,
  listConcepts,
  planIndexes,
  planLogCompile,
  validateBundle,
  type ConceptSummary,
} from '@okfbro/okf-core';
import { openBundle, removeBundleFile, writeBundleFile } from '@okfbro/okf-core/node';
import type { ConceptRow, GeneratedPlan, VaultSummary } from '../../shared/api';

const LIFECYCLE_LABELS: Record<string, string> = {
  draft: 'Rascunho',
  stable: 'Estável',
  deprecated: 'Descontinuado',
};

function conceptRow(concept: ConceptSummary): ConceptRow {
  const firstSource = concept.sources.find((source) => source.lastModified) ?? concept.sources[0];
  const sha = concept.sources
    .map((source) => source.extensions['x-okfbro-sha256'])
    .find((value): value is string => typeof value === 'string');
  const status =
    concept.lifecycle.status === 'other' ? String(concept.lifecycle.raw) : (LIFECYCLE_LABELS[concept.lifecycle.status] ?? concept.lifecycle.status);
  const freshness =
    concept.freshness.state === 'stale'
      ? 'Vencido'
      : concept.freshness.state === 'fresh'
        ? 'Em dia'
        : concept.freshness.state === 'malformed'
          ? 'Data inválida'
          : '';
  return {
    path: concept.path,
    title: concept.title,
    type: concept.type,
    description: concept.description ?? '',
    tags: concept.tags,
    status,
    trust: TRUST_LABELS[concept.trust.tier],
    freshness,
    sourceDate: firstSource?.lastModified ?? null,
    sha256: sha ?? null,
  };
}

/** Pastas onde faz sentido guardar conceitos: sem pastas com ponto e sem `assets`. */
function contentFolders(files: Iterable<string>): string[] {
  const folders = new Set<string>(['']);
  for (const path of files) {
    if (isDotPath(path)) continue;
    let dir = dirnameOf(path);
    while (dir) {
      if (!dir.split('/').some((part) => part === 'assets' || part.startsWith('.'))) folders.add(dir);
      dir = dirnameOf(dir);
    }
  }
  return [...folders].filter((folder) => !folder.startsWith('references')).sort();
}

export async function planGenerated(root: string): Promise<GeneratedPlan> {
  const bundle = await openBundle(root);
  const log = await planLogCompile(bundle);
  const indexes = await planIndexes(bundle);
  return {
    indexes: indexes
      .filter((change): change is typeof change & { status: 'create' | 'update' } => change.status === 'create' || change.status === 'update')
      .map((change) => ({ path: change.path, status: change.status })),
    logs: log.writes.map((write) => write.path),
    fragments: log.consumed.length,
    problems: [...log.problems.map((problem) => `${problem.path}: ${problem.error}`), ...indexes.filter((c) => c.status === 'skipped').map((c) => `${c.path}: ${c.reason ?? 'ignorado'}`)],
  };
}

export async function scanVault(
  root: string,
  options: { label: string; workspace: boolean; now?: Date },
): Promise<VaultSummary> {
  const now = options.now ?? new Date();
  const bundle = await openBundle(root);
  const report = await validateBundle(bundle, { now });
  const concepts = await listConcepts(bundle, now);
  return {
    root,
    label: options.label,
    workspace: options.workspace,
    okfVersion: typeof report.okf_version === 'string' ? report.okf_version : null,
    files: bundle.files.size,
    concepts: concepts.map(conceptRow),
    findings: report.findings,
    counts: { errors: report.errors, warnings: report.warnings, info: report.info },
    folders: contentFolders(bundle.files),
    types: [...new Set(concepts.map((concept) => concept.type))].sort(),
    generated: await planGenerated(root),
  };
}

/**
 * Compila o log a partir dos fragmentos e regenera todos os index.md.
 * Devolve os caminhos gravados e apagados.
 */
export async function writeGenerated(root: string): Promise<string[]> {
  const touched: string[] = [];
  const log = await planLogCompile(await openBundle(root));
  for (const write of log.writes) {
    await writeBundleFile(root, write.path, write.content);
    touched.push(write.path);
  }
  for (const path of log.consumed) {
    await removeBundleFile(root, path);
    touched.push(path);
  }
  const indexes = await planIndexes(await openBundle(root));
  for (const change of indexes) {
    if (change.status === 'create' || change.status === 'update') {
      await writeBundleFile(root, change.path, change.content);
      touched.push(change.path);
    }
  }
  return touched;
}
