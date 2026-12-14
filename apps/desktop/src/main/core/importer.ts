/**
 * Guardar no vault um documento convertido: conceito com frontmatter de
 * proveniência, figuras, arquivo original, registros em `.okfbro/` e o
 * fragmento do log. O índice e o log são gerados depois, por `writeGenerated`.
 */
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { documentId, encodeLinkPath, fragmentFileName, renderConcept, renderFragment, slugify, stringifyFrontmatter, uniqueName } from '@okfbro/okf-core';
import type { AuditReport, ConversionResult } from '@okfbro/worker-client';
import type { DocumentInfo, SaveRequest } from '../../shared/api';
import { cleanRelative, exists, inside, localDate, localTimestamp } from './files';

/** Uma conversão que ainda não foi para o vault: fica numa pasta de trabalho do app. */
export interface StagedConversion {
  id: string;
  /** Pasta de trabalho da conversão. */
  dir: string;
  /** Onde o worker gravou as figuras. */
  assetsDir: string;
  sourcePath: string;
  info: DocumentInfo;
  /** Nome provisório do arquivo; as figuras usam `assets/<slug>/`. */
  slug: string;
  result: ConversionResult;
  /** Texto do original, página por página, para auditar de novo depois de editar. */
  pages: string[];
  audit: AuditReport;
  workerVersion: string;
}

/** Nomes já usados numa pasta do vault: conceitos e pastas de figuras. */
export async function takenNames(root: string, folder: string): Promise<string[]> {
  const names: string[] = [];
  const dir = inside(root, folder);
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) names.push(entry.name.slice(0, -3));
  }
  for (const entry of await readdir(join(dir, 'assets'), { withFileTypes: true }).catch(() => [])) {
    if (entry.isDirectory()) names.push(entry.name);
  }
  return names;
}

export async function chooseSlug(root: string, folder: string, title: string): Promise<string> {
  return uniqueName(slugify(title), await takenNames(root, folder));
}

/** Troca o prefixo das figuras (`assets/<antigo>/` por `assets/<novo>/`) nos links de imagem. */
export function rewriteAssetPrefix(markdown: string, from: string, to: string): string {
  if (from === to) return markdown;
  return markdown.split(`](assets/${from}/`).join(`](assets/${to}/`);
}

async function copyTree(from: string, to: string): Promise<string[]> {
  const copied: string[] = [];
  for (const entry of await readdir(from, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile()) continue;
    await mkdir(to, { recursive: true });
    await copyFile(join(from, entry.name), join(to, entry.name));
    copied.push(entry.name);
  }
  return copied;
}

export interface SaveContext {
  root: string;
  staged: StagedConversion;
  request: SaveRequest;
  /** Pasta do bundle para o original (`references/originais`); vazia para não guardar. */
  sourcesDir: string;
  /** Biblioteca local de originais por SHA-256 (fora do vault). */
  libraryDir: string;
  appVersion: string;
  now?: Date;
}

export interface SaveOutcome {
  conceptPath: string;
  id: string;
  written: string[];
}

export async function saveConversion(context: SaveContext): Promise<SaveOutcome> {
  const { root, staged, request } = context;
  const now = context.now ?? new Date();
  const folder = cleanRelative(request.folder);
  const title = request.title.trim();
  if (!title) throw new Error('o título é obrigatório');
  const type = request.type.trim();
  if (!type) throw new Error('o tipo (type) é obrigatório');

  const taken = await takenNames(root, folder);
  const slug = taken.some((name) => name.toLowerCase() === staged.slug.toLowerCase())
    ? uniqueName(slugify(title), taken)
    : staged.slug;
  const markdown = rewriteAssetPrefix(request.markdown, staged.slug, slug);
  const baseMarkdown = rewriteAssetPrefix(staged.result.markdown, staged.slug, slug);
  const written: string[] = [];
  const conceptRel = folder ? `${folder}/${slug}.md` : `${slug}.md`;
  const id = documentId(now.getTime());
  const ext = extname(staged.sourcePath).toLowerCase() || `.${staged.info.kind}`;

  // Figuras: da pasta de trabalho para assets/<slug>/ ao lado do conceito.
  const assetsRel = folder ? `${folder}/assets/${slug}` : `assets/${slug}`;
  for (const name of await copyTree(staged.assetsDir, inside(root, assetsRel))) written.push(`${assetsRel}/${name}`);

  // Original dentro do bundle, se a equipe guarda os PDFs no repositório.
  let resource: string | undefined;
  if (request.storeSource && context.sourcesDir) {
    const sourcesDir = cleanRelative(context.sourcesDir);
    const dir = inside(root, sourcesDir);
    await mkdir(dir, { recursive: true });
    const existing = (await readdir(dir).catch(() => [])).map((name) => name.replace(/\.[^.]+$/, ''));
    const fileName = `${uniqueName(slug, existing)}${ext}`;
    await copyFile(staged.sourcePath, join(dir, fileName));
    resource = `/${sourcesDir}/${fileName}`;
    written.push(`${sourcesDir}/${fileName}`);
  }

  // Biblioteca local: cada original guardado uma vez, pelo conteúdo.
  const hex = staged.info.sha256.replace(/^sha256:/, '');
  const libraryFile = join(context.libraryDir, 'sha256', hex.slice(0, 2), `${hex}${ext}`);
  if (!(await exists(libraryFile))) {
    await mkdir(dirname(libraryFile), { recursive: true });
    await copyFile(staged.sourcePath, libraryFile);
  }

  const documentDate = request.documentDate || staged.info.documentDate || undefined;
  const ocrTag = staged.result.ocr?.pages.length ? `+rapidocr-${staged.result.ocr.version ?? 'sem-versao'}` : '';
  const converter = `okfbro-${staged.result.engine}${ocrTag}/${staged.workerVersion}`;
  const concept = renderConcept({
    type,
    title,
    description: request.description.trim() || undefined,
    tags: request.tags.map((tag) => tag.trim()).filter(Boolean),
    status: 'draft',
    okfbroId: id,
    generated: { by: `okfbro/${context.appVersion}`, at: localTimestamp(now) },
    sources: [
      {
        id: `${slug}-${staged.info.kind}`,
        resource,
        title: `${title} (${staged.info.kind.toUpperCase()} original)`,
        lastModified: documentDate,
        extensions: {
          'x-okfbro-filename': staged.info.name,
          'x-okfbro-sha256': staged.info.sha256,
          'x-okfbro-pages': staged.info.pages ?? undefined,
          'x-okfbro-converter': converter,
        },
      },
    ],
    body: markdown,
  });
  await writeFile(inside(root, conceptRel), concept, 'utf8');
  written.push(conceptRel);

  // Registros do OKFBro: conversão intocada (base do merge), mapa de origem e versões da fonte.
  const records: Array<[string, string]> = [
    [`.okfbro/base/${id}.md`, baseMarkdown],
    [
      `.okfbro/sourcemaps/${id}.json`,
      `${JSON.stringify({ concept: conceptRel, engine: converter, pages: staged.info.pages, blocks: staged.result.sourcemap }, null, 2)}\n`,
    ],
    [
      `.okfbro/sources/${id}.yaml`,
      stringifyFrontmatter({
        id,
        concept: conceptRel,
        versions: [
          {
            sha256: staged.info.sha256,
            filename: staged.info.name,
            document_date: documentDate ?? null,
            imported_at: localTimestamp(now),
            pages: staged.info.pages,
            bytes: staged.info.bytes,
            resource: resource ?? null,
            converter,
            audit: {
              verdict: staged.audit.verdict,
              coverage: staged.audit.coverage,
              invented_ratio: staged.audit.invented_ratio,
            },
          },
        ],
      }),
    ],
    [
      fragmentFileName(now, slug),
      renderFragment({
        date: localDate(now),
        kind: 'Adicionado',
        text: `[${title.replace(/[[\]\\]/g, '\\$&')}](${encodeLinkPath(conceptRel)}), convertido de "${staged.info.name}"${documentDate ? ` (documento de ${documentDate})` : ''}.`,
      }),
    ],
  ];
  for (const [path, content] of records) {
    const target = inside(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
    written.push(path);
  }
  return { conceptPath: conceptRel, id, written };
}

export function documentKind(path: string): 'pdf' | 'docx' {
  const ext = extname(path).toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (ext === '.docx') return 'docx';
  throw new Error(`formato não suportado: ${basename(path)} (use PDF ou .docx)`);
}
