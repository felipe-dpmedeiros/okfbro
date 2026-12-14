/**
 * Pacote de regras `okfbro`: problemas que o validador oficial não procura,
 * mas que atrapalham a equipe (índices desatualizados, imagens quebradas,
 * nomes que confundem, caminhos que quebram no Windows).
 */
import { Bundle, type ParsedFile } from '../bundle.js';
import { scanBody } from '../markdown.js';
import { basenameOf, dirnameOf, isDotPath, joinPath, stemOf } from '../paths.js';
import { collapseWhitespace, show, sortKey } from '../text.js';
import type { CheckContext } from './okf.js';
import { missingHint } from './okf.js';
import type { FindingSink } from './model.js';

/** Pastas que têm conceitos nelas ou em alguma subpasta. A raiz é ''. */
export function foldersWithConcepts(concepts: readonly string[]): Set<string> {
  const dirs = new Set<string>();
  for (const path of concepts) {
    let dir = dirnameOf(path);
    for (;;) {
      dirs.add(dir);
      if (dir === '') break;
      dir = dirnameOf(dir);
    }
  }
  return dirs;
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k) ?? [];
    list.push(item);
    out.set(k, list);
  }
  return out;
}

export async function checkOkfbro(bundle: Bundle, sink: FindingSink, context: CheckContext): Promise<void> {
  const parsed = await Promise.all(bundle.markdownFiles().map((path) => bundle.file(path)));
  const files = parsed.filter((file): file is ParsedFile => file !== null);
  const concepts = files.filter((file) => Bundle.isConcept(file));
  const resolveLink = (from: string, url: string) => bundle.resolve(from, url, { field: false, rootFallback: context.rootFallback });

  // Imagens e wikilinks no corpo dos conceitos.
  for (const file of concepts) {
    const { scan } = bundle.body(file);
    for (const image of scan.images) {
      if (image.url === '' || image.url.startsWith('#')) continue;
      const resolution = resolveLink(file.path, image.url);
      if (resolution.kind === 'missing') {
        sink.add(file.path, file.bodyLine + image.line - 1, 'X302', `a imagem ${show(image.url)} não está no bundle${missingHint(image.url, resolution)}`);
      }
    }
    for (const wikilink of scan.wikilinks) {
      sink.add(file.path, file.bodyLine + wikilink.line - 1, 'X307', `[[${wikilink.target}]] não é um link em OKF e os agentes não o seguem; escreva [texto](caminho.md) (§6.1)`);
    }
  }

  // Índices: entradas quebradas, itens que faltam e pastas sem índice.
  const conceptPaths = concepts.map((file) => file.path);
  const indexed = foldersWithConcepts(conceptPaths);
  for (const file of files) {
    if (basenameOf(file.path) !== 'index.md') continue;
    if (file.state.kind === 'invalid' || file.state.kind === 'duplicate') continue;
    const dir = dirnameOf(file.path);
    const body = file.closed ? file.body : file.text;
    const offset = file.closed ? file.bodyLine - 1 : 0;
    const scan = scanBody(body);
    const linked = new Set<string>();
    for (const link of scan.links) {
      if (link.url === '' || link.url.startsWith('#')) continue;
      const resolution = resolveLink(file.path, link.url);
      if (resolution.kind === 'found') linked.add(resolution.path);
      if (resolution.kind === 'missing') {
        sink.add(file.path, link.line + offset, 'X303', `a entrada aponta para ${show(link.url)}, que não existe no bundle${missingHint(link.url, resolution)}`);
      }
    }
    for (const wikilink of scan.wikilinks) {
      sink.add(file.path, wikilink.line + offset, 'X307', `[[${wikilink.target}]] não é um link em OKF; escreva [título](caminho.md) (§6.1)`);
    }
    for (const concept of conceptPaths) {
      if (dirnameOf(concept) === dir && !linked.has(concept)) {
        sink.add(file.path, null, 'X304', `o conceito ${basenameOf(concept)} não aparece neste índice (§8)`);
      }
    }
    for (const sub of indexed) {
      if (sub === '' || dirnameOf(sub) !== dir) continue;
      if (!linked.has(sub) && !linked.has(joinPath(sub, 'index.md'))) {
        sink.add(file.path, null, 'X304', `a subpasta ${basenameOf(sub)}/ não aparece neste índice (§8)`);
      }
    }
  }
  for (const dir of [...indexed].sort()) {
    if (dir !== '' && !bundle.files.has(joinPath(dir, 'index.md'))) {
      sink.add(dir, null, 'X305', 'a pasta tem conceitos mas não tem index.md; um índice ajuda pessoas e agentes a achar o que existe (§8)');
    }
  }

  // Caminhos que viram o mesmo arquivo no Windows e no macOS.
  for (const group of bundle.caseCollisions()) {
    const [first, ...others] = group;
    if (first === undefined) continue;
    sink.add(first, null, 'X306', `${[first, ...others].map(show).join(' e ')} só diferem em maiúsculas e minúsculas; no Windows e no macOS eles viram o mesmo arquivo (§6)`);
  }

  // Títulos repetidos na mesma pasta.
  for (const group of groupBy(concepts, (file) => dirnameOf(file.path)).values()) {
    const seen = new Map<string, string>();
    for (const file of group) {
      if (file.state.kind !== 'ok') continue;
      const title = file.state.meta['title'];
      if (typeof title !== 'string' || title.trim() === '') continue;
      const key = collapseWhitespace(title.normalize('NFC')).toLowerCase();
      const previous = seen.get(key);
      if (previous === undefined) seen.set(key, file.path);
      else sink.add(file.path, 1, 'X308', `o título ${show(title)} também é usado por ${basenameOf(previous)} nesta pasta; o índice fica ambíguo`);
    }
  }

  // Nomes de arquivo quase iguais na mesma pasta.
  const candidates = files.filter((file) => !isDotPath(file.path) && basenameOf(file.path) !== 'index.md' && basenameOf(file.path) !== 'log.md');
  for (const group of groupBy(candidates, (file) => dirnameOf(file.path)).values()) {
    const byKey = groupBy(group, (file) => sortKey(stemOf(file.path)).replace(/[^\p{L}\p{N}]/gu, ''));
    for (const [key, similar] of byKey) {
      if (key === '' || similar.length < 2) continue;
      const [first, ...rest] = similar;
      if (first === undefined) continue;
      for (const file of rest) {
        if (file.path.toLowerCase() === first.path.toLowerCase()) continue;
        sink.add(file.path, null, 'X309', `o nome é quase igual ao de ${basenameOf(first.path)}; nomes parecidos confundem o índice e as buscas`);
      }
    }
  }
}
