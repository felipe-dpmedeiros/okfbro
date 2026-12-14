/**
 * Contrato entre a interface (renderer) e o processo principal.
 * Tudo aqui atravessa o IPC: só objetos simples, sem classes nem Map.
 */
import type { BranchStatus } from '@okfbro/github';
import type { Finding } from '@okfbro/okf-core';
import type { AuditReport, ConversionResult, OcrReport } from '@okfbro/worker-client';

export type { AuditReport, BranchStatus, ConversionResult, Finding, OcrReport };

export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  userData: string;
  packaged: boolean;
}

export interface Settings {
  /** `github.com` ou o host do GitHub Enterprise. */
  githubHost: string;
  /** Client ID do GitHub App ou OAuth App com device flow. Vazio: login por token. */
  githubClientId: string;
  /** `dono/nome` do repositório do vault. */
  repository: string;
  /** Pasta do repositório onde fica o bundle. Vazio: a raiz. */
  vaultPath: string;
  /** Quem verifica, no formato `human:<id>`. */
  verifierId: string;
  /** Onde guardar o arquivo original dentro do bundle. Vazio: não guardar. */
  sourcesDir: string;
  /** `type` sugerido para documentos convertidos. */
  defaultType: string;
  lastVault: string;
}

export interface ConceptRow {
  path: string;
  title: string;
  type: string;
  description: string;
  tags: string[];
  status: string;
  trust: string;
  freshness: string;
  sourceDate: string | null;
  sha256: string | null;
}

export interface GeneratedPlan {
  indexes: { path: string; status: 'create' | 'update' }[];
  logs: string[];
  fragments: number;
  problems: string[];
}

export interface VaultSummary {
  root: string;
  label: string;
  /** Veio do GitHub pelo app: dá para publicar. */
  workspace: boolean;
  okfVersion: string | null;
  files: number;
  concepts: ConceptRow[];
  findings: Finding[];
  counts: { errors: number; warnings: number; info: number };
  folders: string[];
  types: string[];
  generated: GeneratedPlan;
}

export interface DocumentInfo {
  path: string;
  name: string;
  kind: 'pdf' | 'docx';
  bytes: number;
  sha256: string;
  pages: number | null;
  title: string | null;
  documentDate: string | null;
  pagesWithoutText: number[];
  /** Conceito que já veio deste mesmo arquivo (mesmo SHA-256). */
  duplicateOf: string | null;
}

export interface ConvertRequest {
  path: string;
  folder: string;
  title: string;
}

export interface ConversionSession {
  id: string;
  info: DocumentInfo;
  slug: string;
  result: ConversionResult;
  audit: AuditReport;
}

export interface SaveRequest {
  sessionId: string;
  folder: string;
  type: string;
  title: string;
  description: string;
  tags: string[];
  documentDate: string | null;
  markdown: string;
  storeSource: boolean;
}

export interface SaveResult {
  conceptPath: string;
  written: string[];
  summary: VaultSummary;
}

export interface RepositoryInfo {
  nameWithOwner: string;
  defaultBranch: string;
  private: boolean;
  canPush: boolean;
  url: string;
}

export interface ProposalInfo {
  branch: string;
  number: number;
  url: string;
  headCommit: string;
}

export interface WorkspaceInfo {
  root: string;
  commit: string;
  branch: string;
  downloadedAt: string;
  proposal: ProposalInfo | null;
  changes: { added: string[]; modified: string[]; deleted: string[] };
  skipped: { path: string; reason: string }[];
  /** Mudaram aqui e no GitHub; publicar fica bloqueado até escolher a versão. */
  conflicts: string[];
}

export interface GitHubStatus {
  host: string;
  clientId: string;
  connected: boolean;
  login: string | null;
  repository: RepositoryInfo | null;
  workspace: WorkspaceInfo | null;
  error: string | null;
}

export interface DeviceLogin {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
}

export interface PublishedProposal {
  url: string;
  number: number;
  branch: string;
  draft: boolean;
  /** O repositório não aceita PR em rascunho: saiu um PR normal. */
  draftFallback: boolean;
}

export type PublishOutcome =
  | { status: 'nothing_to_publish' }
  | { status: 'blocked'; reason: string; findings: Finding[] }
  | { status: 'needs_refresh'; reason: string; conflicts: string[] }
  | ({ status: 'published' } & PublishedProposal)
  | ({ status: 'updated' } & PublishedProposal);

export interface RefreshOutcome {
  commit: string;
  updated: string[];
  kept: string[];
  conflicts: string[];
  regenerated: boolean;
  proposalClosed: boolean;
}

export interface DiagnosticCheck {
  name: string;
  ok: boolean | null;
  detail: string;
}

export interface DiagnosticsReport {
  checks: DiagnosticCheck[];
  text: string;
}

export interface ProgressEvent {
  scope: 'convert' | 'download' | 'publish';
  done: number;
  total: number;
  message: string;
}

/** Erro que atravessa o IPC com uma mensagem para a pessoa e um tipo para o código. */
export interface ApiErrorPayload {
  message: string;
  kind: string;
}

export interface OkfbroApi {
  appInfo(): Promise<AppInfo>;
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;

  chooseVault(): Promise<VaultSummary | null>;
  openVault(path: string): Promise<VaultSummary>;
  currentVault(): Promise<VaultSummary | null>;
  rescanVault(): Promise<VaultSummary>;
  writeGenerated(): Promise<VaultSummary>;
  readVaultFile(path: string): Promise<string>;

  chooseDocuments(): Promise<string[]>;
  inspectDocument(path: string): Promise<DocumentInfo>;
  convertDocument(request: ConvertRequest): Promise<ConversionSession>;
  cancelConversion(): Promise<void>;
  auditMarkdown(sessionId: string, markdown: string): Promise<AuditReport>;
  renderPage(sessionId: string, page: number): Promise<string>;
  saveDocument(request: SaveRequest): Promise<SaveResult>;

  githubStatus(): Promise<GitHubStatus>;
  startDeviceLogin(): Promise<DeviceLogin>;
  waitDeviceLogin(): Promise<GitHubStatus>;
  cancelDeviceLogin(): Promise<void>;
  saveToken(token: string): Promise<GitHubStatus>;
  logout(): Promise<GitHubStatus>;
  connectRepository(repository: string, vaultPath: string): Promise<GitHubStatus>;
  downloadVault(): Promise<VaultSummary>;
  refreshWorkspace(): Promise<RefreshOutcome>;
  resolveConflict(path: string, keep: 'local' | 'remote'): Promise<GitHubStatus>;
  publish(request: { title: string; description: string }): Promise<PublishOutcome>;
  listBranches(): Promise<BranchStatus[]>;
  deleteBranch(name: string): Promise<void>;
  openExternal(url: string): Promise<void>;

  runDiagnostics(): Promise<DiagnosticsReport>;

  onProgress(listener: (event: ProgressEvent) => void): () => void;
}

/** Métodos chamados por `ipcRenderer.invoke`, com o mesmo nome do canal. */
export const API_METHODS = [
  'appInfo',
  'getSettings',
  'saveSettings',
  'chooseVault',
  'openVault',
  'currentVault',
  'rescanVault',
  'writeGenerated',
  'readVaultFile',
  'chooseDocuments',
  'inspectDocument',
  'convertDocument',
  'cancelConversion',
  'auditMarkdown',
  'renderPage',
  'saveDocument',
  'githubStatus',
  'startDeviceLogin',
  'waitDeviceLogin',
  'cancelDeviceLogin',
  'saveToken',
  'logout',
  'connectRepository',
  'downloadVault',
  'refreshWorkspace',
  'resolveConflict',
  'publish',
  'listBranches',
  'deleteBranch',
  'openExternal',
  'runDiagnostics',
] as const satisfies readonly Exclude<keyof OkfbroApi, 'onProgress'>[];

export type ApiMethod = (typeof API_METHODS)[number];

export const PROGRESS_CHANNEL = 'okfbro:progress';

export const DEFAULT_SETTINGS: Settings = {
  githubHost: 'github.com',
  githubClientId: '',
  repository: '',
  vaultPath: '',
  verifierId: '',
  sourcesDir: 'references/originais',
  defaultType: 'Reference',
  lastVault: '',
};
