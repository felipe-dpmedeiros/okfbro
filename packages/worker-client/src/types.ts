/** Resultados do worker Python, com os nomes de campo que ele envia. */

export interface Progress {
  done: number;
  total: number;
  message: string;
}

export interface EngineInfo {
  available: boolean;
  version?: string | null;
  [key: string]: unknown;
}

export interface WorkerInfo {
  worker: string;
  python: string;
  /** `sys.executable` do worker: mostra se é o Python embutido ou o venv. */
  executable?: string;
  platform: string;
  engines: Record<string, EngineInfo>;
}

export interface PdfPageInfo {
  page: number;
  width: number;
  height: number;
  chars: number;
  has_text: boolean;
  images: number;
}

export interface TocEntry {
  title: string;
  level: number;
  page: number | null;
}

export interface PdfInspection {
  path: string;
  sha256: string;
  bytes: number;
  pages: number;
  page_info: PdfPageInfo[];
  metadata: Record<string, string>;
  /** Data do documento (AAAA-MM-DD), lida de ModDate ou CreationDate. */
  document_date: string | null;
  title: string | null;
  toc: TocEntry[];
  tagged: boolean;
  pages_without_text: number[];
}

export interface RenderedPage {
  page: number;
  width: number;
  height: number;
  png_base64: string;
}

export interface SourceText {
  kind: 'pdf' | 'docx';
  /** Texto de cada página. Um .docx vira uma página só. */
  pages: string[];
}

export interface SourceMapEntry {
  /** Primeira e última linha do bloco no Markdown, contando de 1. */
  lines: [number, number];
  pages: number[];
  kind: string;
}

export interface ConversionWarning {
  kind: string;
  message: string;
  page?: number;
  lines?: string[];
}

export interface ConvertedFigure {
  file: string;
  page: number | null;
  width?: number;
  height?: number;
}

export interface OcrPage {
  page: number;
  lines: number;
  /** Confiança média do motor, de 0 a 1. */
  confidence: number;
  /** Texto lido, na ordem de leitura: é a referência da auditoria nessa página. */
  text: string;
}

export interface OcrReport {
  engine: string;
  version: string | null;
  model: string;
  language: string;
  dpi: number;
  pages: OcrPage[];
}

export interface ConversionResult {
  engine: string;
  markdown: string;
  sourcemap: SourceMapEntry[];
  figures: ConvertedFigure[];
  warnings: ConversionWarning[];
  /** Linhas tiradas como cabeçalho ou rodapé. A auditoria as ignora. */
  removed_lines: string[];
  title: string;
  document_date: string | null;
  sha256: string;
  pages: number | null;
  stats: Record<string, number>;
  /** Leitura das páginas digitalizadas; `null` quando nenhuma página precisou de OCR. */
  ocr?: OcrReport | null;
}

export interface ConvertParams {
  /** Caminho absoluto do PDF ou .docx. */
  path: string;
  kind?: 'pdf' | 'docx';
  engine?: 'basic' | 'docling';
  /** Pasta absoluta onde as figuras são gravadas. */
  asset_dir?: string;
  /** Prefixo dos links das figuras no Markdown, por exemplo `assets/sistema-x`. */
  asset_prefix?: string;
}

export interface CompareParams {
  markdown: string;
  /** Documento original. Pode ser trocado por `pages` já extraídas. */
  path?: string;
  kind?: 'pdf' | 'docx';
  pages?: string[];
  ignore_lines?: string[];
  thresholds?: { coverage?: number; invented?: number };
  /** Páginas lidas por OCR: a referência delas é o texto lido. */
  ocr_pages?: number[];
  /** Páginas digitalizadas que não entraram com texto. */
  unread_pages?: number[];
}

export interface AuditReport {
  /** `conferir`: passou, mas há página lida por OCR e a pessoa precisa olhar a imagem. */
  verdict: 'ok' | 'conferir' | 'revisar';
  /** Por que não é "ok", quando há um motivo claro. */
  reason?: string | null;
  ocr_pages?: number[];
  unread_pages?: number[];
  coverage: number;
  invented_ratio: number;
  source_tokens: number;
  markdown_tokens: number;
  pages: { page: number; tokens: number; coverage: number }[];
  missing_spans: { page: number; tokens: number; text: string }[];
  invented_spans: { line: number; end_line: number; tokens: number; text: string }[];
  invented_numbers: string[];
  missing_numbers: string[];
  thresholds: { coverage: number; invented: number };
}
