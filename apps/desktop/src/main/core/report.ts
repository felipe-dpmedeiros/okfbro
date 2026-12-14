/** Corpo do PR: o que muda, de onde veio, fidelidade e validação. PRs pela API não usam o template do repositório. */
import { parseYamlBlock } from '@okfbro/okf-core';

export interface SourceVersion {
  concept: string;
  filename: string;
  documentDate: string | null;
  sha256: string;
  verdict: string | null;
  coverage: number | null;
}

/** Lê `.okfbro/sources/<id>.yaml` e devolve a versão mais recente. */
export function readSourceRecord(text: string): SourceVersion | null {
  const parsed = parseYamlBlock(text);
  if (parsed.kind !== 'ok' || typeof parsed.value !== 'object' || parsed.value === null) return null;
  const record = parsed.value as { concept?: unknown; versions?: unknown };
  const versions = Array.isArray(record.versions) ? record.versions : [];
  const last = versions.at(-1) as Record<string, unknown> | undefined;
  if (!last) return null;
  const audit = (last.audit ?? {}) as Record<string, unknown>;
  return {
    concept: String(record.concept ?? ''),
    filename: String(last.filename ?? ''),
    documentDate: typeof last.document_date === 'string' ? last.document_date : null,
    sha256: String(last.sha256 ?? ''),
    verdict: typeof audit.verdict === 'string' ? audit.verdict : null,
    coverage: typeof audit.coverage === 'number' ? audit.coverage : null,
  };
}

const escapeCell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function buildPullRequestBody(input: {
  description: string;
  changes: { added: string[]; modified: string[]; deleted: string[] };
  sources: SourceVersion[];
  validation: { errors: number; warnings: number };
  appVersion: string;
}): string {
  const lines: string[] = [];
  if (input.description.trim()) lines.push(input.description.trim(), '');
  lines.push('## Mudanças', '');
  const list = (label: string, paths: string[]) => {
    for (const path of paths) lines.push(`- ${label}: \`${path}\``);
  };
  list('Adicionado', input.changes.added);
  list('Alterado', input.changes.modified);
  list('Apagado', input.changes.deleted);
  if (input.sources.length > 0) {
    lines.push('', '## Fontes', '', '| Conceito | Arquivo original | Data do documento | Fidelidade | SHA-256 |', '| --- | --- | --- | --- | --- |');
    for (const source of input.sources) {
      const label = source.verdict === 'ok' ? 'ok' : source.verdict === 'conferir' ? 'conferir' : 'revisar';
      const fidelity = source.coverage === null ? '—' : `${label} (${(source.coverage * 100).toFixed(1)}% do texto)`;
      lines.push(
        `| \`${escapeCell(source.concept)}\` | ${escapeCell(source.filename)} | ${source.documentDate ?? '—'} | ${fidelity} | \`${source.sha256.replace(/^sha256:/, '').slice(0, 12)}\` |`,
      );
    }
  }
  lines.push(
    '',
    '## Validação',
    '',
    `OKF v0.3 e regras do OKFBro: ${input.validation.errors} erros, ${input.validation.warnings} avisos.`,
    '',
    `> Proposta aberta pelo OKFBro ${input.appVersion}. Ela nasce em rascunho: marque como pronta para revisão quando quiser acionar os code owners.`,
  );
  return `${lines.join('\n')}\n`;
}
