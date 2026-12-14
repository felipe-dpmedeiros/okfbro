/**
 * Pacote de regras `okf`: porte do validador oficial da OKF v0.3
 * (`skills/okf-generate/scripts/validate.py`, Apache-2.0, Google LLC).
 * Os códigos e os critérios são os mesmos; veja NOTICE.md para as diferenças.
 */
import { Bundle, type ParsedFile, type Resolution } from '../bundle.js';
import { startsWithFrontmatter, type FrontmatterState } from '../frontmatter.js';
import { computationFenceCount, topHeadings } from '../markdown.js';
import { basenameOf, dirnameOf } from '../paths.js';
import { asList, isBlank, isRecord, pyStr, show, splitLines, yamlTypeName } from '../text.js';
import { compareInstants, DATE_RE, isDateOnly, parseTimestamp, type Instant } from '../time.js';
import { FindingSink } from './model.js';

const STATUSES: readonly string[] = ['draft', 'stable', 'deprecated'];
export const ACTOR_RE = /^(?:[^\s/:]+\/\S+|[A-Za-z][A-Za-z0-9+.-]*:\S+)$/;
const SPDX_RE = /^[A-Za-z0-9.+-]+(?: (?:AND|OR|WITH) [A-Za-z0-9.+-]+)*$/;
const KNOWN_KEYS: ReadonlySet<string> = new Set([
  'type', 'title', 'description', 'resource', 'tags', 'sources', 'usage_window',
  'generated', 'verified', 'status', 'superseded_by', 'stale_after', 'runtime',
  'parameters', 'computation', 'executor', 'attester', 'timestamp',
]);

/** Versão como lista de números, como `version_tuple()` do validador oficial. */
export function versionTuple(value: unknown): number[] | null {
  const out: number[] = [];
  for (const part of pyStr(value).split('.')) {
    if (!/^\s*[+-]?\d+\s*$/.test(part)) return null;
    out.push(Number.parseInt(part.trim(), 10));
  }
  return out;
}

function compareTuples(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

/** Dica para um caminho que não foi achado. */
export function missingHint(target: string, resolution: Resolution): string {
  if (resolution.kind === 'missing' && resolution.caseVariant !== undefined) {
    return `; existe ${show(resolution.caseVariant)}, com outra combinação de maiúsculas, e os caminhos diferenciam maiúsculas (§6)`;
  }
  if (target.includes('\\')) return '; use / e não \\ para separar pastas';
  return '';
}

export interface CheckContext {
  okfVersion: unknown;
  /** O bundle declara 0.2 ou anterior, ou não declara versão (§6.2). */
  rootFallback: boolean;
}

export class OkfChecker {
  readonly sink = new FindingSink();
  filesChecked = 0;
  readonly context: CheckContext = { okfVersion: null, rootFallback: true };

  constructor(
    private readonly bundle: Bundle,
    private readonly now: Instant,
  ) {}

  async run(): Promise<void> {
    this.context.okfVersion = await this.readOkfVersion();
    const version = this.context.okfVersion;
    const declared = version === null || version === undefined ? null : versionTuple(version);
    this.context.rootFallback = declared === null || compareTuples(declared, [0, 2]) <= 0;

    if (!this.bundle.files.has('index.md')) {
      this.sink.add('.', null, 'W125', 'crie um index.md na raiz do bundle com okf_version: "0.3" (§8.1)');
    }
    for (const path of this.bundle.markdownFiles()) {
      this.filesChecked++;
      const file = await this.bundle.file(path);
      if (file === null) {
        this.sink.add(path, null, 'X301', 'o arquivo não está em UTF-8, então não dá para ler o frontmatter nem o corpo (§4)');
        continue;
      }
      const name = basenameOf(path);
      if (name === 'index.md') this.checkIndex(file);
      else if (name === 'log.md') this.checkLog(file);
      else this.checkMarkdown(file);
    }
  }

  private async readOkfVersion(): Promise<unknown> {
    if (!this.bundle.files.has('index.md')) return null;
    const file = await this.bundle.file('index.md');
    if (file === null || file.state.kind !== 'ok') return null;
    return file.state.meta['okf_version'] ?? null;
  }

  private frontmatter(file: ParsedFile): FrontmatterState {
    const { state } = file;
    if (state.kind === 'duplicate') {
      this.sink.add(file.path, state.line, 'E007', `o frontmatter repete a chave ${show(state.key)}; as chaves devem ser únicas (§4)`);
    } else if (state.kind === 'invalid') {
      this.sink.add(file.path, 1, 'E002', `o frontmatter não é um mapeamento YAML legível: ${state.reason} (§4)`);
    }
    return state;
  }

  // ---- arquivos reservados (§8 e §9) --------------------------------------

  private checkIndex(file: ParsedFile): void {
    const path = file.path;
    if (dirnameOf(path) !== '') {
      if (startsWithFrontmatter(file.text)) {
        this.sink.add(path, 1, 'E004', 'um index.md abaixo da raiz do bundle não tem frontmatter (§8)');
      }
      return;
    }
    const state = this.frontmatter(file);
    if (state.kind === 'absent') {
      this.sink.add(path, 1, 'W125', 'dê ao index.md da raiz um frontmatter com okf_version: "0.3" (§8.1)');
      return;
    }
    if (state.kind !== 'ok') return;
    const version = state.meta['okf_version'];
    if (isBlank(version)) {
      this.sink.add(path, 1, 'W125', 'acrescente okf_version: "0.3" ao index.md da raiz (§8.1)');
    } else if (typeof version !== 'string') {
      this.sink.add(path, 1, 'W117', `escreva okf_version entre aspas, por exemplo "0.3" (§8.1); encontrado ${show(version)}`);
    }
    const license = state.meta['license'];
    if (
      typeof license === 'string' &&
      !SPDX_RE.test(license) &&
      this.resolve(path, license, true).kind === 'missing'
    ) {
      this.sink.add(path, 1, 'W116', `license ${show(license)} não é uma expressão SPDX nem um arquivo do bundle (§8.1)`);
    }
  }

  private checkLog(file: ParsedFile): void {
    if (startsWithFrontmatter(file.text)) {
      this.sink.add(file.path, 1, 'E006', 'o log.md não tem frontmatter (§9)');
    }
    const source = file.closed ? file.body : splitLines(file.text).join('\n');
    const offset = file.closed ? file.bodyLine - 1 : 0;
    const dates: Array<{ line: number; date: string }> = [];
    for (const heading of topHeadings(source)) {
      if (heading.depth !== 2) continue;
      const line = heading.line + offset;
      if (DATE_RE.test(heading.source)) dates.push({ line, date: heading.source });
      else this.sink.add(file.path, line, 'E005', `um título de data do log.md tem a forma AAAA-MM-DD (§9); encontrado ${show(heading.source)}`);
    }
    for (let i = 1; i < dates.length; i++) {
      const newer = dates[i - 1];
      const older = dates[i];
      if (newer && older && older.date > newer.date) {
        this.sink.add(file.path, older.line, 'W118', `o log.md põe a data mais nova primeiro (§9); ${older.date} vem depois de ${newer.date}`);
      }
    }
  }

  // ---- conceitos (§3.2, §4, §5, §6, §10) ----------------------------------

  private checkMarkdown(file: ParsedFile): void {
    const path = file.path;
    const state = this.frontmatter(file);
    if (state.kind === 'absent') {
      this.sink.add(path, 1, 'W120', 'não é um conceito: o arquivo não tem frontmatter (§3.2)');
      return;
    }
    if (state.kind !== 'ok') return;
    const meta = state.meta;
    const type = meta['type'];
    if (typeof type !== 'string' || type.trim() === '') {
      this.sink.add(path, 1, 'W120', 'não é um conceito: o frontmatter não tem type preenchido (§3.2)');
      return;
    }

    this.checkStrings(path, meta);
    this.checkTags(path, meta);
    this.checkLifecycle(path, meta);
    const generatedAt = this.checkGenerated(path, meta);
    this.checkVerified(path, meta, generatedAt);
    const sourceIds = this.checkSources(path, meta);
    this.checkStaleAfter(path, meta);
    if (!isBlank(meta['resource'])) this.checkPathField(path, 'resource', meta['resource']);
    this.checkBody(file, sourceIds);
    if (type === 'Attested Computation') this.checkComputation(file, meta);
    const unknown = Object.keys(meta)
      .filter((key) => !KNOWN_KEYS.has(key) && !key.startsWith('x-'))
      .sort();
    if (unknown.length > 0) {
      this.sink.add(path, 1, 'I203', `chaves de extensão sem o prefixo x-: ${unknown.join(', ')} (§4.1)`);
    }
  }

  private checkStrings(path: string, meta: Record<string, unknown>): void {
    for (const key of ['type', 'title', 'description', 'status']) {
      const value = meta[key];
      if (value !== null && value !== undefined && typeof value !== 'string') {
        this.sink.add(path, 1, 'W117', `escreva ${key} entre aspas: o valor é lido como ${yamlTypeName(value)}, não como texto (§4)`);
      }
    }
  }

  private checkTags(path: string, meta: Record<string, unknown>): void {
    const tags = meta['tags'];
    if (typeof tags === 'string' && tags.trim() !== '') {
      const hint = tags.includes(',') ? `; os consumidores leem isso como a tag única ${show(tags)}` : '';
      this.sink.add(path, 1, 'W110', `escreva tags como uma lista YAML (§4.1 e §11.2)${hint}`);
    } else if (tags !== null && tags !== undefined && !Array.isArray(tags) && typeof tags !== 'string') {
      this.sink.add(path, 1, 'W110', 'escreva tags como uma lista YAML de textos (§4.1)');
    }
  }

  private checkLifecycle(path: string, meta: Record<string, unknown>): void {
    const status = meta['status'];
    if (!isBlank(status) && !(typeof status === 'string' && STATUSES.includes(status))) {
      this.sink.add(path, 1, 'W105', `status é draft, stable ou deprecated; os consumidores tratam ${show(status)} como não atual (§5.4)`);
    }
    const supersededBy = meta['superseded_by'];
    if (isBlank(supersededBy)) return;
    if (status !== 'deprecated') {
      this.sink.add(path, 1, 'W123', 'superseded_by só tem efeito com status: deprecated (§5.4)');
    }
    this.checkPathField(path, 'superseded_by', supersededBy);
  }

  private checkGenerated(path: string, meta: Record<string, unknown>): Instant | null {
    const generated = meta['generated'];
    if (isBlank(generated)) return null;
    if (!isRecord(generated) || isBlank(generated['by'])) {
      this.sink.add(path, 1, 'W102', 'generated é um mapeamento com o campo by (§5.2)');
      return null;
    }
    this.checkActor(path, 'generated.by', generated['by']);
    const at = generated['at'];
    if (isBlank(at)) return null;
    const moment = this.checkTimestamp(path, 'generated.at', at);
    if (moment !== null && isDateOnly(at)) {
      this.sink.add(path, 1, 'W122', 'escreva generated.at com data e hora, porque os consumidores comparam com verified[].at (§5)');
    }
    return moment;
  }

  private checkVerified(path: string, meta: Record<string, unknown>, generatedAt: Instant | null): void {
    const times: Instant[] = [];
    asList(meta['verified']).forEach((event, index) => {
      const field = `verified[${index}]`;
      if (!isRecord(event) || isBlank(event['by']) || isBlank(event['at'])) {
        this.sink.add(path, 1, 'W104', `${field} precisa de by e at; os consumidores ignoram a verificação (§5.2)`);
        return;
      }
      this.checkActor(path, `${field}.by`, event['by']);
      const moment = this.checkTimestamp(path, `${field}.at`, event['at']);
      if (moment !== null) {
        times.push(moment);
        if (isDateOnly(event['at'])) {
          this.sink.add(path, 1, 'W122', `escreva ${field}.at com data e hora, porque os consumidores comparam com generated.at (§5)`);
        }
      }
    });
    if (times.length > 0 && generatedAt !== null && times.every((time) => compareInstants(time, generatedAt) < 0)) {
      this.sink.add(path, 1, 'I204', 'nenhuma verificação é atual: todas são anteriores a generated.at, então os consumidores leem o conceito como não verificado (§5.3)');
    }
  }

  private checkSources(path: string, meta: Record<string, unknown>): Set<string> {
    const ids = new Set<string>();
    const sharedWindow = meta['usage_window'];
    if (!isBlank(sharedWindow)) this.checkWindow(path, 'usage_window', sharedWindow);
    asList(meta['sources']).forEach((entry, index) => {
      const field = `sources[${index}]`;
      if (!isRecord(entry) || isBlank(entry['resource'])) {
        this.sink.add(path, 1, 'W106', `${field} precisa de resource; os consumidores ignoram a fonte (§5.1)`);
        return;
      }
      const rawId = entry['id'];
      if (!isBlank(rawId)) {
        const id = pyStr(rawId);
        if (ids.has(id)) this.sink.add(path, 1, 'W107', `${field}.id ${show(id)} não é único (§5.1)`);
        ids.add(id);
      }
      if (!isBlank(entry['author'])) this.checkActor(path, `${field}.author`, entry['author']);
      if (!isBlank(entry['last_modified'])) this.checkTimestamp(path, `${field}.last_modified`, entry['last_modified']);
      if (!isBlank(entry['usage_window'])) this.checkWindow(path, `${field}.usage_window`, entry['usage_window']);
      if (!isBlank(entry['usage_count']) && isBlank(sharedWindow) && isBlank(entry['usage_window'])) {
        this.sink.add(path, 1, 'W109', `${field}.usage_count precisa de um usage_window que diga o período (§5.1)`);
      }
      const resource = entry['resource'];
      if (typeof resource === 'string' && !/\s/.test(resource)) {
        this.checkPathField(path, `${field}.resource`, resource);
      }
    });
    return ids;
  }

  private checkWindow(path: string, field: string, window: unknown): void {
    if (!isRecord(window) || isBlank(window['from']) || isBlank(window['to'])) {
      this.sink.add(path, 1, 'W101', `${field} é um mapeamento { from, to } de datas (§5.1)`);
      return;
    }
    this.checkTimestamp(path, `${field}.from`, window['from']);
    this.checkTimestamp(path, `${field}.to`, window['to']);
  }

  private checkStaleAfter(path: string, meta: Record<string, unknown>): void {
    const value = meta['stale_after'];
    if (isBlank(value)) return;
    const moment = parseTimestamp(value);
    if (moment === null) {
      this.sink.add(path, 1, 'W101', `stale_after não é uma data legível, então os consumidores nunca tratam o conceito como atual (§5.5); encontrado ${show(value)}`);
    } else if (compareInstants(this.now, moment) >= 0) {
      this.sink.add(path, 1, 'I201', `o conceito está vencido: stale_after ${pyStr(value)} já passou (§5.5)`);
    }
  }

  private checkComputation(file: ParsedFile, meta: Record<string, unknown>): void {
    const path = file.path;
    if (isBlank(meta['runtime'])) {
      this.sink.add(path, 1, 'W111', 'uma Attested Computation precisa de runtime (§10.2)');
    }
    const fences = computationFenceCount(file.body, this.bundle.body(file).tree);
    if (!isBlank(meta['computation'])) {
      this.checkPathField(path, 'computation', meta['computation']);
      if (fences > 0) {
        this.sink.add(path, 1, 'W112', 'com o campo computation, não ponha também um bloco cercado na seção Computation (§10.3)');
      }
    } else if (fences === 0) {
      this.sink.add(path, 1, 'W112', 'sem computação: não há campo computation nem bloco cercado numa seção Computation, então o conceito não pode ser atestado (§10.3)');
    } else if (fences > 1) {
      this.sink.add(path, 1, 'W126', `deixe exatamente um bloco cercado na seção Computation; os consumidores usam o primeiro de ${fences} (§10.3)`);
    }
    asList(meta['parameters']).forEach((entry, index) => {
      if (!isRecord(entry) || isBlank(entry['name']) || isBlank(entry['type'])) {
        this.sink.add(path, 1, 'W113', `parameters[${index}] precisa de name e type (§10.2)`);
      }
    });
    for (const key of ['executor', 'attester']) {
      const value = meta[key];
      if (isBlank(value)) continue;
      if (!isRecord(value) || isBlank(value['resource'])) {
        this.sink.add(path, 1, 'W114', `${key} é um mapeamento com o campo resource (§10.2)`);
        continue;
      }
      if (key === 'executor' && !Array.isArray(value['receipt'])) {
        this.sink.add(path, 1, 'W114', 'executor.receipt lista os campos que uma execução devolve (§10.2)');
      }
      this.checkPathField(path, `${key}.resource`, value['resource']);
    }
    if (isBlank(meta['attester'])) {
      this.sink.add(path, 1, 'I205', 'sem attester, os consumidores não podem mostrar valores desta computação como atestados (§10.2)');
    }
  }

  // ---- corpo (§5.1 e §6.1) -------------------------------------------------

  private checkBody(file: ParsedFile, sourceIds: ReadonlySet<string>): void {
    const { scan } = this.bundle.body(file);
    const events = [
      ...scan.footnotes.map((item) => ({ ...item, order: 0, label: item.label, url: '' })),
      ...scan.links.map((item) => ({ ...item, order: 1, label: '', url: item.url })),
    ].sort((a, b) => a.line - b.line || a.order - b.order || a.column - b.column);
    const reported = new Set<string>();
    for (const event of events) {
      const line = file.bodyLine + event.line - 1;
      if (event.order === 0) {
        if (!sourceIds.has(event.label) && !reported.has(event.label)) {
          reported.add(event.label);
          this.sink.add(file.path, line, 'W108', `a nota de rodapé [^${event.label}] não tem uma fonte em sources com esse id (§5.1)`);
        }
        continue;
      }
      if (event.url === '' || event.url.startsWith('#')) continue;
      const resolution = this.resolve(file.path, event.url, false);
      if (resolution.kind === 'missing') {
        this.sink.add(file.path, line, 'W115', `o destino do link ${show(event.url)} não está no bundle (§6.1)${missingHint(event.url, resolution)}`);
      }
    }
  }

  // ---- valores --------------------------------------------------------------

  private checkActor(path: string, field: string, value: unknown): void {
    if (typeof value !== 'string' || !ACTOR_RE.test(value)) {
      this.sink.add(path, 1, 'W103', `${field} é um ator: <produtor>/<versão> ou <esquema>:<id>, como human:<id> (§7); encontrado ${show(value)}`);
    }
  }

  private checkTimestamp(path: string, field: string, value: unknown): Instant | null {
    const moment = parseTimestamp(value);
    if (moment === null) {
      this.sink.add(path, 1, 'W101', `${field} é uma data e hora RFC 3339 com fuso, como 2026-06-30T14:00:00Z, ou uma data como 2026-06-30 (§5); encontrado ${show(value)}`);
    }
    return moment;
  }

  private checkPathField(path: string, field: string, value: unknown): void {
    if (typeof value !== 'string') return;
    const resolution = this.resolve(path, value, true);
    if (resolution.kind === 'missing') {
      this.sink.add(path, 1, 'W116', `${field} ${show(value)} não aponta para um arquivo do bundle (§6.2)${missingHint(value, resolution)}`);
    } else if (resolution.kind === 'fallback') {
      this.sink.add(path, 1, 'W119', `${field} ${show(value)} só é achado a partir da raiz do bundle, pela regra de compatibilidade da v0.2; escreva /${value} (§6.2)`);
    }
  }

  private resolve(from: string, target: string, field: boolean): Resolution {
    return this.bundle.resolve(from, target, { field, rootFallback: this.context.rootFallback });
  }
}
