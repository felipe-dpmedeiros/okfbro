/**
 * Gravação de frontmatter e de conceitos novos.
 *
 * Datas, números e palavras como `yes`/`on` vão sempre entre aspas: o
 * `validate.py` oficial lê com PyYAML (YAML 1.1), que transformaria
 * `2026-11-30` em data e `on` em booleano.
 */
import { Document, Scalar, YAMLSeq, isMap, isScalar, isSeq, visit } from 'yaml';

const AMBIGUOUS =
  /^(?:\d{4}-\d{1,2}-\d{1,2}(?:[Tt ].*)?|[-+]?(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|0x[0-9a-fA-F_]+|0o?[0-7_]+|0b[01_]+|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN)|\d+(?::[0-5]?\d)+(?:\.\d*)?|y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF|null|Null|NULL|~|)$/;

/** Frontmatter YAML (sem os `---`), com a ordem das chaves preservada. */
export function stringifyFrontmatter(data: Record<string, unknown>, options: { flowLists?: string[] } = {}): string {
  const doc = new Document(data, { version: '1.2' });
  visit(doc, {
    Scalar(_key, node) {
      if (typeof node.value === 'string' && AMBIGUOUS.test(node.value)) node.type = Scalar.QUOTE_DOUBLE;
    },
  });
  for (const key of options.flowLists ?? []) {
    const node = isMap(doc.contents) ? doc.contents.get(key, true) : undefined;
    if (isSeq(node) && (node as YAMLSeq).items.every((item) => isScalar(item))) node.flow = true;
  }
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false });
}

/** Documento com frontmatter: `---`, o YAML, `---`, uma linha em branco e o corpo. */
export function renderDocument(frontmatter: Record<string, unknown>, body: string, options: { flowLists?: string[] } = {}): string {
  const yaml = stringifyFrontmatter(frontmatter, options);
  const text = body.replace(/^\n+/, '');
  return `---\n${yaml}---\n\n${text.endsWith('\n') || text === '' ? text : `${text}\n`}`;
}

export interface SourceEntry {
  id: string;
  resource?: string;
  title?: string;
  author?: string;
  /** Data do documento (AAAA-MM-DD ou data e hora RFC 3339). */
  lastModified?: string;
  /** Extensões `x-okfbro-*`. */
  extensions?: Record<string, unknown>;
}

export interface NewConcept {
  type: string;
  title: string;
  description?: string;
  tags?: string[];
  status?: string;
  /** `x-okfbro-id`: liga o conceito aos registros em `.okfbro/`. */
  okfbroId?: string;
  generated?: { by: string; at: string };
  sources?: SourceEntry[];
  /** Outras chaves, no fim. */
  extra?: Record<string, unknown>;
  body: string;
}

/** Conceito novo no formato do plano (seção 5.2). */
export function renderConcept(concept: NewConcept): string {
  const data: Record<string, unknown> = { type: concept.type, title: concept.title };
  if (concept.description) data.description = concept.description;
  if (concept.tags && concept.tags.length > 0) data.tags = concept.tags;
  if (concept.status) data.status = concept.status;
  if (concept.okfbroId) data['x-okfbro-id'] = concept.okfbroId;
  if (concept.generated) data.generated = { by: concept.generated.by, at: concept.generated.at };
  if (concept.sources && concept.sources.length > 0) {
    data.sources = concept.sources.map((source) => {
      const entry: Record<string, unknown> = { id: source.id };
      if (source.resource) entry.resource = source.resource;
      if (source.title) entry.title = source.title;
      if (source.author) entry.author = source.author;
      if (source.lastModified) entry.last_modified = source.lastModified;
      for (const [key, value] of Object.entries(source.extensions ?? {})) {
        if (value !== undefined && value !== null && value !== '') entry[key] = value;
      }
      return entry;
    });
  }
  Object.assign(data, concept.extra ?? {});
  return renderDocument(data, concept.body, { flowLists: ['tags'] });
}
