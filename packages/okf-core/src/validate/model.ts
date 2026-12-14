export type Level = 'error' | 'warning' | 'info';

/** Um achado. As chaves são as mesmas do `--json` do validador oficial. */
export interface Finding {
  /** Caminho relativo à raiz, ou `.` para o bundle inteiro. */
  path: string;
  line: number | null;
  level: Level;
  code: string;
  message: string;
}

export type RulePack = 'okf' | 'okfbro';

export interface RuleInfo {
  code: string;
  level: Level;
  pack: RulePack;
  /** Nome curto da regra, para a interface. */
  title: string;
  /** Seção da especificação OKF v0.3. */
  section?: string;
}

const rule = (code: string, level: Level, pack: RulePack, title: string, section?: string): RuleInfo =>
  section === undefined ? { code, level, pack, title } : { code, level, pack, title, section };

/**
 * Catálogo das regras. Os códigos `E`, `W` e `I` são os do validador oficial
 * (`validate.py`) e têm o mesmo significado. Os códigos `X` são do OKFBro.
 */
export const RULES: readonly RuleInfo[] = [
  rule('E002', 'error', 'okf', 'Frontmatter que não é um mapeamento YAML', '4'),
  rule('E004', 'error', 'okf', 'index.md de subpasta com frontmatter', '8'),
  rule('E005', 'error', 'okf', 'Título de data do log.md fora do formato AAAA-MM-DD', '9'),
  rule('E006', 'error', 'okf', 'log.md com frontmatter', '9'),
  rule('E007', 'error', 'okf', 'Chave repetida no frontmatter', '4'),
  rule('W101', 'warning', 'okf', 'Data ou período em formato inválido', '5'),
  rule('W102', 'warning', 'okf', 'generated sem by', '5.2'),
  rule('W103', 'warning', 'okf', 'Ator em formato inválido', '7'),
  rule('W104', 'warning', 'okf', 'Verificação sem by ou at', '5.2'),
  rule('W105', 'warning', 'okf', 'status fora de draft, stable e deprecated', '5.4'),
  rule('W106', 'warning', 'okf', 'Fonte sem resource', '5.1'),
  rule('W107', 'warning', 'okf', 'id de fonte repetido', '5.1'),
  rule('W108', 'warning', 'okf', 'Nota de rodapé sem fonte com esse id', '5.1'),
  rule('W109', 'warning', 'okf', 'usage_count sem usage_window', '5.1'),
  rule('W110', 'warning', 'okf', 'tags não é uma lista', '4.1'),
  rule('W111', 'warning', 'okf', 'Attested Computation sem runtime', '10.2'),
  rule('W112', 'warning', 'okf', 'Computação ausente ou em dois lugares', '10.3'),
  rule('W113', 'warning', 'okf', 'Parâmetro sem name ou type', '10.2'),
  rule('W114', 'warning', 'okf', 'executor ou attester malformado', '10.2'),
  rule('W115', 'warning', 'okf', 'Link para arquivo que não está no bundle', '6.1'),
  rule('W116', 'warning', 'okf', 'Campo de caminho que não aponta para um arquivo', '6.2'),
  rule('W117', 'warning', 'okf', 'Valor que deveria estar entre aspas', '4'),
  rule('W118', 'warning', 'okf', 'log.md fora da ordem (mais novo primeiro)', '9'),
  rule('W119', 'warning', 'okf', 'Caminho que só resolve pela regra da v0.2', '6.2'),
  rule('W120', 'warning', 'okf', 'Arquivo .md que não é conceito', '3.2'),
  rule('W122', 'warning', 'okf', 'Data sem hora em generated ou verified', '5'),
  rule('W123', 'warning', 'okf', 'superseded_by sem status: deprecated', '5.4'),
  rule('W125', 'warning', 'okf', 'Falta okf_version no index.md da raiz', '8.1'),
  rule('W126', 'warning', 'okf', 'Mais de um bloco na seção Computation', '10.3'),
  rule('I201', 'info', 'okf', 'Conceito vencido (stale_after passou)', '5.5'),
  rule('I203', 'info', 'okf', 'Chave de extensão sem o prefixo x-', '4.1'),
  rule('I204', 'info', 'okf', 'Nenhuma verificação é atual', '5.3'),
  rule('I205', 'info', 'okf', 'Computação sem attester', '10.2'),
  rule('X301', 'error', 'okfbro', 'Arquivo .md que não está em UTF-8', '4'),
  rule('X302', 'warning', 'okfbro', 'Imagem que não está no bundle', '3.2'),
  rule('X303', 'warning', 'okfbro', 'Entrada de índice que aponta para arquivo inexistente', '8'),
  rule('X304', 'warning', 'okfbro', 'Conceito ou subpasta fora do index.md da pasta', '8'),
  rule('X305', 'info', 'okfbro', 'Pasta com conceitos e sem index.md', '8'),
  rule('X306', 'warning', 'okfbro', 'Caminhos que só diferem em maiúsculas e minúsculas', '6'),
  rule('X307', 'warning', 'okfbro', 'Wikilink, que não é link em OKF', '6.1'),
  rule('X308', 'warning', 'okfbro', 'Título repetido na mesma pasta'),
  rule('X309', 'info', 'okfbro', 'Nomes de arquivo quase iguais na mesma pasta'),
];

const BY_CODE = new Map(RULES.map((info) => [info.code, info]));

export function ruleInfo(code: string): RuleInfo | undefined {
  return BY_CODE.get(code);
}

export interface ValidationReport {
  bundle: string;
  okf_version: unknown;
  files_checked: number;
  errors: number;
  warnings: number;
  info: number;
  findings: Finding[];
}

export class FindingSink {
  readonly findings: Finding[] = [];

  add(path: string, line: number | null, code: string, message: string): void {
    const level = ruleInfo(code)?.level;
    if (level === undefined) throw new Error(`código de regra desconhecido: ${code}`);
    this.findings.push({ path, line, level, code, message });
  }
}
