/**
 * Um bundle OKF lido de qualquer origem: pasta local, árvore do GitHub ou
 * memória. O núcleo não usa `node:fs`; a origem só lista e lê arquivos.
 */
import type { Root } from 'mdast';
import { splitFrontmatter, type SplitDocument } from './frontmatter.js';
import { parseMarkdown, scanBody, type BodyScan } from './markdown.js';
import {
  basenameOf,
  comparePaths,
  dirnameOf,
  isDotPath,
  normalizeFrom,
  RESERVED_NAMES,
  SCHEME_RE,
} from './paths.js';
import { decodeUtf8, percentDecode } from './text.js';

export interface BundleSource {
  /** Todos os arquivos, em caminhos POSIX relativos à raiz. Inclui pastas com ponto; não inclui `.git`. */
  listFiles(): Promise<readonly string[]>;
  readFile(path: string): Promise<Uint8Array>;
  /** Nome para mostrar (caminho absoluto, repositório e branch...). */
  readonly label?: string;
}

/** Origem em memória: útil para testes, para o app e para árvores vindas do GitHub. */
export function memorySource(files: Record<string, string | Uint8Array>, label = 'memória'): BundleSource {
  const encoder = new TextEncoder();
  return {
    label,
    async listFiles() {
      return Object.keys(files);
    },
    async readFile(path) {
      const content = files[path];
      if (content === undefined) throw new Error(`arquivo não encontrado: ${path}`);
      return typeof content === 'string' ? encoder.encode(content) : content;
    },
  };
}

export interface ParsedFile extends SplitDocument {
  path: string;
  text: string;
}

export type Resolution =
  | { kind: 'external' }
  | { kind: 'found'; path: string }
  /** Achado só a partir da raiz, pela compatibilidade com a v0.2 (§6.2). */
  | { kind: 'fallback'; path: string }
  | { kind: 'missing'; path: string; caseVariant?: string };

export class Bundle {
  readonly files: ReadonlySet<string>;
  readonly dirs: ReadonlySet<string>;
  private readonly lower = new Map<string, string[]>();
  private readonly texts = new Map<string, Promise<string | null>>();
  private readonly parsed = new Map<string, Promise<ParsedFile | null>>();
  private readonly trees = new Map<string, { tree: Root; scan: BodyScan }>();

  private constructor(
    readonly source: BundleSource,
    paths: readonly string[],
  ) {
    const files = new Set<string>();
    const dirs = new Set<string>(['']);
    for (const raw of paths) {
      const path = raw.replace(/^\/+/, '');
      if (path === '' || path.split('/')[0] === '.git') continue;
      files.add(path);
      let dir = dirnameOf(path);
      while (dir !== '' && !dirs.has(dir)) {
        dirs.add(dir);
        dir = dirnameOf(dir);
      }
    }
    this.files = files;
    this.dirs = dirs;
    for (const path of [...files, ...dirs]) {
      const key = path.toLowerCase();
      const list = this.lower.get(key) ?? [];
      list.push(path);
      this.lower.set(key, list);
    }
  }

  static async open(source: BundleSource): Promise<Bundle> {
    return new Bundle(source, await source.listFiles());
  }

  get label(): string {
    return this.source.label ?? 'bundle';
  }

  exists(path: string): boolean {
    return this.files.has(path) || this.dirs.has(path);
  }

  /** Outro caminho que existe e só difere deste em maiúsculas e minúsculas. */
  caseVariant(path: string): string | undefined {
    return this.lower.get(path.toLowerCase())?.find((candidate) => candidate !== path);
  }

  /** Grupos de caminhos que só diferem em maiúsculas e minúsculas. */
  caseCollisions(): string[][] {
    return [...this.lower.values()].filter((list) => list.length > 1).map((list) => [...list].sort());
  }

  /** Arquivos `.md` que fazem parte do bundle, na ordem do validador oficial. */
  markdownFiles(): string[] {
    return [...this.files].filter((path) => path.endsWith('.md') && !isDotPath(path)).sort(comparePaths);
  }

  /** Arquivos `.md` não reservados: candidatos a conceito (§3.2). */
  conceptCandidates(): string[] {
    return this.markdownFiles().filter((path) => !RESERVED_NAMES.has(basenameOf(path)));
  }

  /** Texto do arquivo em UTF-8, sem BOM. `null` quando os bytes não são UTF-8. */
  text(path: string): Promise<string | null> {
    let pending = this.texts.get(path);
    if (!pending) {
      pending = this.source.readFile(path).then(decodeUtf8);
      this.texts.set(path, pending);
    }
    return pending;
  }

  /** Arquivo separado em frontmatter e corpo. `null` quando não é UTF-8. */
  file(path: string): Promise<ParsedFile | null> {
    let pending = this.parsed.get(path);
    if (!pending) {
      pending = this.text(path).then((text) => (text === null ? null : { path, text, ...splitFrontmatter(text) }));
      this.parsed.set(path, pending);
    }
    return pending;
  }

  /** Árvore e links do corpo, calculados uma vez por arquivo. */
  body(file: ParsedFile): { tree: Root; scan: BodyScan } {
    let cached = this.trees.get(file.path);
    if (!cached) {
      const tree = parseMarkdown(file.body);
      cached = { tree, scan: scanBody(file.body, tree) };
      this.trees.set(file.path, cached);
    }
    return cached;
  }

  /** Um arquivo é conceito quando não é reservado e tem `type` preenchido (§3.2). */
  static isConcept(file: ParsedFile): boolean {
    if (RESERVED_NAMES.has(basenameOf(file.path)) || isDotPath(file.path)) return false;
    if (file.state.kind !== 'ok') return false;
    const type = file.state.meta['type'];
    return typeof type === 'string' && type.trim() !== '';
  }

  /**
   * Resolve o destino de um link ou de um campo de caminho (§6).
   * `rootFallback` liga a regra de compatibilidade da v0.2 (§6.2), só para campos.
   */
  resolve(from: string, target: string, options: { field: boolean; rootFallback: boolean }): Resolution {
    if (SCHEME_RE.test(target) || target.startsWith('//')) return { kind: 'external' };
    const clean = percentDecode(target.split('#', 1)[0]?.split('?', 1)[0] ?? '');
    if (clean === '') return { kind: 'found', path: from };
    const base = clean.startsWith('/') ? '' : dirnameOf(from);
    const candidate = normalizeFrom(base, clean.replace(/^\/+/, ''));
    if (candidate === null) return { kind: 'external' };
    if (this.exists(candidate)) return { kind: 'found', path: candidate };
    if (options.field && options.rootFallback && !clean.startsWith('/')) {
      const alternative = normalizeFrom('', clean);
      if (alternative !== null && this.exists(alternative)) return { kind: 'fallback', path: alternative };
    }
    const caseVariant = this.caseVariant(candidate);
    return caseVariant === undefined ? { kind: 'missing', path: candidate } : { kind: 'missing', path: candidate, caseVariant };
  }
}
