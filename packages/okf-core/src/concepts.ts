/**
 * Lista de conceitos com o que o app mostra de cada um: título, tipo,
 * fontes, data do documento de origem, confiança, status e validade.
 */
import { Bundle, type ParsedFile } from './bundle.js';
import { stemOf } from './paths.js';
import { asList, isBlank, isRecord } from './text.js';
import { toInstant, type Instant } from './time.js';
import { freshnessOf, lifecycleOf, trustOf, type Freshness, type Lifecycle, type TrustInfo } from './trust.js';

export interface SourceSummary {
  id: string | null;
  resource: string;
  title: string | null;
  /** `last_modified`: data em que a própria fonte mudou (para o OKFBro, a data do documento). */
  lastModified: string | null;
  /** Chaves `x-okfbro-*` da fonte (nome original, hash, versão, páginas...). */
  extensions: Record<string, unknown>;
}

export interface ConceptSummary {
  path: string;
  /** Identificador do conceito: o caminho sem `.md` (§2). */
  id: string;
  type: string;
  title: string;
  description: string | null;
  tags: string[];
  sources: SourceSummary[];
  trust: TrustInfo;
  lifecycle: Lifecycle;
  freshness: Freshness;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function summarizeConcept(file: ParsedFile, now: Instant): ConceptSummary | null {
  if (!Bundle.isConcept(file) || file.state.kind !== 'ok') return null;
  const meta = file.state.meta;
  const sources: SourceSummary[] = [];
  for (const entry of asList(meta['sources'])) {
    if (!isRecord(entry) || isBlank(entry['resource'])) continue;
    const extensions: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(entry)) if (key.startsWith('x-okfbro-')) extensions[key] = value;
    sources.push({
      id: isBlank(entry['id']) ? null : String(entry['id']),
      resource: String(entry['resource']),
      title: stringOrNull(entry['title']),
      lastModified: stringOrNull(entry['last_modified']),
      extensions,
    });
  }
  return {
    path: file.path,
    id: file.path.replace(/\.md$/, ''),
    type: String(meta['type']).trim(),
    title: stringOrNull(meta['title']) ?? stemOf(file.path),
    description: stringOrNull(meta['description']),
    // §11.2: um texto sozinho é uma tag; não se divide por vírgulas.
    tags: asList(meta['tags']).filter((tag): tag is string => typeof tag === 'string' && tag.trim() !== ''),
    sources,
    trust: trustOf(meta),
    lifecycle: lifecycleOf(meta),
    freshness: freshnessOf(meta, now),
  };
}

export async function listConcepts(bundle: Bundle, now: Instant | Date | string = new Date()): Promise<ConceptSummary[]> {
  const instant = toInstant(now);
  if (instant === null) throw new RangeError(`data inválida: ${String(now)}`);
  const out: ConceptSummary[] = [];
  for (const path of bundle.conceptCandidates()) {
    const file = await bundle.file(path);
    if (file === null) continue;
    const summary = summarizeConcept(file, instant);
    if (summary) out.push(summary);
  }
  return out;
}
