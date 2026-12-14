/**
 * Processo principal: implementa a API que a interface chama pelo IPC.
 * Junta o okf-core, o worker Python e o GitHub, e guarda o estado do app.
 */
import { app, clipboard, dialog, net, safeStorage, session, shell, type BrowserWindow, type WebContents } from 'electron';
import { realpathSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import {
  GitHub,
  GitHubError,
  deleteBranch,
  endpointsFor,
  getRepository,
  getViewer,
  listBranches,
  parseRepo,
  pollDeviceToken,
  requestDeviceCode,
  type BranchStatus,
  type DeviceCode,
  type FetchLike,
  type RepoRef,
} from '@okfbro/github';
import { ulid } from '@okfbro/okf-core';
import {
  WorkerClient,
  WorkerRequestError,
  resolveWorkerCommand,
  workerApi,
  type AuditReport,
  type WorkerCommand,
} from '@okfbro/worker-client';
import {
  DEFAULT_SETTINGS,
  PROGRESS_CHANNEL,
  type AppInfo,
  type ConversionSession,
  type ConvertRequest,
  type DeviceLogin,
  type DiagnosticCheck,
  type DiagnosticsReport,
  type DocumentInfo,
  type GitHubStatus,
  type OkfbroApi,
  type ProgressEvent,
  type PublishOutcome,
  type RefreshOutcome,
  type RepositoryInfo,
  type SaveRequest,
  type SaveResult,
  type Settings,
  type VaultSummary,
  type WorkspaceInfo,
} from '../shared/api';
import { cleanRelative, exists, inside, sha256File } from './core/files';
import { chooseSlug, documentKind, saveConversion, type StagedConversion } from './core/importer';
import { auditRequest, referenceTexts } from './core/reference';
import { buildPullRequestBody, readSourceRecord, type SourceVersion } from './core/report';
import { scanVault, writeGenerated } from './core/vault';
import { Workspace, workspaceDir } from './core/workspace';

type Api = Omit<OkfbroApi, 'onProgress'>;

interface OpenVault {
  root: string;
  label: string;
  workspace: Workspace | null;
}

/** Erro com tipo, para a interface decidir o que mostrar. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly kind: string,
  ) {
    super(message);
  }
}

export function errorPayload(error: unknown): { message: string; kind: string } {
  if (error instanceof GitHubError || error instanceof WorkerRequestError || error instanceof AppError) {
    return { message: error.message, kind: error.kind };
  }
  return { message: error instanceof Error ? error.message : String(error), kind: 'error' };
}

/** `path` fica dentro de `dir`? Compara os caminhos reais, sem links simbólicos. */
function within(dir: string, path: string): boolean {
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  const rel = relative(real(dir), real(path));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * Espera no máximo `ms`. Uma chamada de rede ou do sistema sem prazo pode travar o
 * diagnóstico e o teste de fumaça para sempre; com o prazo, vira um erro com nome.
 */
function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<Awaited<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} não respondeu em ${Math.round(ms / 1000)} s`)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export class Controller implements Api {
  readonly #userData: string;
  readonly #settingsFile: string;
  readonly #tokenFile: string;
  #settings: Settings = { ...DEFAULT_SETTINGS };
  #token: string | null = null;
  #viewer: string | null = null;
  #repository: RepositoryInfo | null = null;
  #vault: OpenVault | null = null;
  #worker: WorkerClient | null = null;
  #workerCommand: WorkerCommand | null = null;
  #workerVersion = '';
  #sessions = new Map<string, StagedConversion>();
  #conversion: AbortController | null = null;
  #device: { code: DeviceCode; abort: AbortController } | null = null;
  #contents: WebContents | null = null;

  constructor(userData = app.getPath('userData')) {
    this.#userData = userData;
    this.#settingsFile = join(userData, 'settings.json');
    this.#tokenFile = join(userData, 'github-token.bin');
  }

  async init(): Promise<void> {
    await mkdir(this.#userData, { recursive: true });
    // Conversões não sobrevivem a um reinício: a pasta de trabalho delas é só lixo.
    await rm(join(this.#userData, 'conversions'), { recursive: true, force: true });
    const saved = await readFile(this.#settingsFile, 'utf8').catch(() => null);
    if (saved) this.#settings = { ...DEFAULT_SETTINGS, ...(JSON.parse(saved) as Partial<Settings>) };
    const encrypted = await readFile(this.#tokenFile).catch(() => null);
    if (encrypted && (await safeStorage.isAsyncEncryptionAvailable())) {
      try {
        const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(encrypted);
        this.#token = result;
        // A chave do cofre mudou: grava de novo com a chave nova.
        if (shouldReEncrypt) await writeFile(this.#tokenFile, await safeStorage.encryptStringAsync(result));
      } catch {
        this.#token = null;
      }
    }
    const command = resolveWorkerCommand({
      resourcesPath: app.isPackaged ? process.resourcesPath : undefined,
      repoRoot: app.isPackaged ? undefined : resolve(app.getAppPath(), '..', '..'),
    });
    if (command) {
      this.#workerCommand = command;
      this.#worker = new WorkerClient({
        command,
        requestTimeoutMs: 30 * 60_000,
        onLog: (line) => console.error(`[worker] ${line}`),
      });
    }
  }

  attach(window: BrowserWindow): void {
    this.#contents = window.webContents;
  }

  async dispose(): Promise<void> {
    this.#device?.abort.abort();
    this.#conversion?.abort();
    await this.#worker?.dispose();
  }

  #progress(event: ProgressEvent): void {
    if (this.#contents && !this.#contents.isDestroyed()) this.#contents.send(PROGRESS_CHANNEL, event);
  }

  #api() {
    if (!this.#worker) {
      throw new AppError(
        'o worker Python não foi encontrado; em desenvolvimento, crie o venv em python/worker/.venv (veja o README)',
        'worker_unavailable',
      );
    }
    return workerApi(this.#worker);
  }

  // ---------- app e configurações ----------

  async appInfo(): Promise<AppInfo> {
    return {
      version: app.getVersion(),
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      userData: this.#userData,
      packaged: app.isPackaged,
    };
  }

  async getSettings(): Promise<Settings> {
    return { ...this.#settings };
  }

  async saveSettings(patch: Partial<Settings>): Promise<Settings> {
    const next: Settings = { ...this.#settings };
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const value = patch[key];
      if (typeof value === 'string') next[key] = value.trim();
    }
    next.githubHost = next.githubHost.replace(/^https?:\/\//, '').replace(/\/+$/, '') || 'github.com';
    if (next.githubHost !== this.#settings.githubHost) {
      this.#viewer = null;
      this.#repository = null;
    }
    this.#settings = next;
    await writeFile(this.#settingsFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    return { ...next };
  }

  // ---------- vault ----------

  async #summary(): Promise<VaultSummary> {
    const vault = this.#vault;
    if (!vault) throw new AppError('nenhum vault aberto', 'no_vault');
    return scanVault(vault.root, { label: vault.label, workspace: vault.workspace !== null });
  }

  async #workspaceFor(root: string): Promise<Workspace | null> {
    const base = join(this.#userData, 'workspaces');
    const absolute = resolve(root);
    if (!absolute.startsWith(base)) return null;
    let dir = absolute;
    while (dir.startsWith(base) && dir !== base) {
      const workspace = await Workspace.load(dir);
      if (workspace) return resolve(workspace.vaultRoot) === absolute ? workspace : null;
      dir = resolve(dir, '..');
    }
    return null;
  }

  async chooseVault(): Promise<VaultSummary | null> {
    const result = await dialog.showOpenDialog({
      title: 'Abrir a pasta do vault OKF',
      properties: ['openDirectory', 'createDirectory'],
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return null;
    return this.openVault(path);
  }

  async openVault(path: string): Promise<VaultSummary> {
    const info = await stat(path).catch(() => null);
    if (!info?.isDirectory()) throw new AppError(`a pasta não existe: ${path}`, 'not_found');
    const workspace = await this.#workspaceFor(path);
    this.#vault = { root: path, label: workspace ? workspace.state.repository : basename(path), workspace };
    if (this.#settings.lastVault !== path) await this.saveSettings({ lastVault: path });
    return this.#summary();
  }

  async currentVault(): Promise<VaultSummary | null> {
    if (this.#vault) return this.#summary();
    const last = this.#settings.lastVault;
    if (last && (await exists(last))) return this.openVault(last).catch(() => null);
    return null;
  }

  async rescanVault(): Promise<VaultSummary> {
    return this.#summary();
  }

  async writeGenerated(): Promise<VaultSummary> {
    if (!this.#vault) throw new AppError('nenhum vault aberto', 'no_vault');
    await writeGenerated(this.#vault.root);
    return this.#summary();
  }

  async readVaultFile(path: string): Promise<string> {
    if (!this.#vault) throw new AppError('nenhum vault aberto', 'no_vault');
    return readFile(inside(this.#vault.root, path), 'utf8');
  }

  // ---------- documentos ----------

  async chooseDocuments(): Promise<string[]> {
    const result = await dialog.showOpenDialog({
      title: 'Escolher documentos para converter',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF e Word', extensions: ['pdf', 'docx'] }],
    });
    return result.canceled ? [] : result.filePaths;
  }

  async inspectDocument(path: string): Promise<DocumentInfo> {
    const kind = documentKind(path);
    const info = await stat(path).catch(() => null);
    if (!info?.isFile()) throw new AppError(`arquivo não encontrado: ${path}`, 'not_found');
    let pages: number | null = null;
    let title: string | null = null;
    let documentDate: string | null = null;
    let pagesWithoutText: number[] = [];
    let sha256: string;
    if (kind === 'pdf') {
      const inspection = await this.#api().inspectPdf(path);
      pages = inspection.pages;
      title = inspection.title;
      documentDate = inspection.document_date;
      pagesWithoutText = inspection.pages_without_text;
      sha256 = inspection.sha256;
    } else {
      sha256 = await sha256File(path);
    }
    let duplicateOf: string | null = null;
    if (this.#vault) {
      const summary = await this.#summary();
      duplicateOf = summary.concepts.find((concept) => concept.sha256 === sha256)?.path ?? null;
    }
    return { path, name: basename(path), kind, bytes: info.size, sha256, pages, title, documentDate, pagesWithoutText, duplicateOf };
  }

  async convertDocument(request: ConvertRequest): Promise<ConversionSession> {
    const vault = this.#vault;
    if (!vault) throw new AppError('abra um vault antes de converter', 'no_vault');
    const api = this.#api();
    const info = await this.inspectDocument(request.path);
    const folder = cleanRelative(request.folder);
    const slug = await chooseSlug(vault.root, folder, request.title || info.title || basename(request.path).replace(/\.[^.]+$/, ''));
    const id = ulid();
    const dir = join(this.#userData, 'conversions', id);
    const assetsDir = join(dir, 'assets');
    await mkdir(assetsDir, { recursive: true });

    this.#conversion?.abort();
    const abort = new AbortController();
    this.#conversion = abort;
    const onProgress = (scope: string) => (progress: { done: number; total: number; message: string }) =>
      this.#progress({ scope: 'convert', done: progress.done, total: progress.total, message: `${scope}: ${progress.message}` });
    try {
      if (!this.#workerVersion) this.#workerVersion = (await api.info()).worker;
      this.#progress({ scope: 'convert', done: 0, total: 1, message: 'convertendo' });
      const result = await api.convert(
        { path: request.path, kind: info.kind, asset_dir: assetsDir, asset_prefix: `assets/${slug}` },
        { signal: abort.signal, onProgress: onProgress('convertendo') },
      );
      this.#progress({ scope: 'convert', done: 1, total: 1, message: 'auditando com o texto do original' });
      const { pages: layer } = await api.sourceText(request.path, info.kind);
      const pages = referenceTexts(layer, result.ocr);
      const audit = await api.compare(auditRequest(pages, result), { signal: abort.signal });
      const staged: StagedConversion = { id, dir, assetsDir, sourcePath: request.path, info, slug, result, pages, audit, workerVersion: this.#workerVersion };
      this.#sessions.set(id, staged);
      return { id, info, slug, result, audit };
    } catch (error) {
      await rm(dir, { recursive: true, force: true });
      throw error;
    } finally {
      if (this.#conversion === abort) this.#conversion = null;
    }
  }

  async cancelConversion(): Promise<void> {
    this.#conversion?.abort();
  }

  #session(id: string): StagedConversion {
    const session = this.#sessions.get(id);
    if (!session) throw new AppError('esta conversão não está mais aberta; converta de novo', 'not_found');
    return session;
  }

  async auditMarkdown(sessionId: string, markdown: string): Promise<AuditReport> {
    const session = this.#session(sessionId);
    return this.#api().compare(auditRequest(session.pages, session.result, markdown));
  }

  async renderPage(sessionId: string, page: number): Promise<string> {
    const session = this.#session(sessionId);
    if (session.info.kind !== 'pdf') throw new AppError('a visualização de página é só para PDF', 'unsupported');
    const rendered = await this.#api().renderPage(session.sourcePath, page, 1.5);
    return `data:image/png;base64,${rendered.png_base64}`;
  }

  async saveDocument(request: SaveRequest): Promise<SaveResult> {
    const vault = this.#vault;
    if (!vault) throw new AppError('nenhum vault aberto', 'no_vault');
    const staged = this.#session(request.sessionId);
    const saved = await saveConversion({
      root: vault.root,
      staged,
      request,
      sourcesDir: this.#settings.sourcesDir,
      libraryDir: join(this.#userData, 'library'),
      appVersion: app.getVersion(),
    });
    await writeGenerated(vault.root);
    this.#sessions.delete(request.sessionId);
    await rm(staged.dir, { recursive: true, force: true });
    return { conceptPath: saved.conceptPath, written: saved.written, summary: await this.#summary() };
  }

  // ---------- GitHub ----------

  #endpoints() {
    return endpointsFor(this.#settings.githubHost);
  }

  /** A rede do Chromium: proxy, PAC e certificados do sistema. */
  #fetch: FetchLike = (input, init) => net.fetch(input, init);

  #gh(): GitHub {
    if (!this.#token) throw new AppError('entre no GitHub primeiro', 'unauthorized');
    const { apiUrl, graphqlUrl } = this.#endpoints();
    return new GitHub({ token: this.#token, fetch: this.#fetch, apiUrl, graphqlUrl, userAgent: `okfbro/${app.getVersion()}` });
  }

  #repoRef(): RepoRef {
    if (!this.#settings.repository) throw new AppError('escolha o repositório do vault', 'no_repository');
    return parseRepo(this.#settings.repository);
  }

  async #currentWorkspace(): Promise<Workspace | null> {
    if (!this.#settings.repository) return null;
    return Workspace.load(workspaceDir(this.#userData, this.#settings.githubHost, this.#repoRef()));
  }

  async #workspaceInfo(workspace: Workspace | null): Promise<WorkspaceInfo | null> {
    if (!workspace) return null;
    const proposal = workspace.state.proposal;
    return {
      root: workspace.vaultRoot,
      commit: workspace.state.commit,
      branch: workspace.state.branch,
      downloadedAt: workspace.state.downloadedAt,
      proposal: proposal ? { branch: proposal.branch, number: proposal.number, url: proposal.url, headCommit: proposal.headCommit } : null,
      changes: await workspace.changes(),
      skipped: workspace.state.skipped,
      conflicts: workspace.state.conflicts,
    };
  }

  async githubStatus(): Promise<GitHubStatus> {
    let error: string | null = null;
    if (this.#token) {
      try {
        const gh = this.#gh();
        this.#viewer ??= (await getViewer(gh)).login;
        if (this.#settings.repository && !this.#repository) {
          const repo = await getRepository(gh, this.#repoRef());
          this.#repository = { nameWithOwner: repo.nameWithOwner, defaultBranch: repo.defaultBranch, private: repo.private, canPush: repo.canPush, url: repo.htmlUrl };
        }
      } catch (caught) {
        error = errorPayload(caught).message;
      }
    }
    return {
      host: this.#settings.githubHost,
      clientId: this.#settings.githubClientId,
      connected: Boolean(this.#token),
      login: this.#viewer,
      repository: this.#repository,
      workspace: await this.#workspaceInfo(await this.#currentWorkspace().catch(() => null)),
      error,
    };
  }

  async #storeToken(token: string): Promise<void> {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new AppError('o sistema não oferece cofre de senhas; o token não pode ser guardado com segurança', 'insecure_storage');
    }
    await writeFile(this.#tokenFile, await safeStorage.encryptStringAsync(token));
    this.#token = token;
    this.#viewer = null;
    this.#repository = null;
  }

  async startDeviceLogin(): Promise<DeviceLogin> {
    const clientId = this.#settings.githubClientId;
    if (!clientId) throw new AppError('informe o Client ID do GitHub App da equipe, ou use um token', 'no_client_id');
    this.#device?.abort.abort();
    const code = await requestDeviceCode({ clientId, scope: 'repo', webUrl: this.#endpoints().webUrl, fetch: this.#fetch });
    this.#device = { code, abort: new AbortController() };
    clipboard.writeText(code.userCode);
    await shell.openExternal(code.verificationUri);
    return { userCode: code.userCode, verificationUri: code.verificationUri, expiresIn: code.expiresIn };
  }

  async waitDeviceLogin(): Promise<GitHubStatus> {
    const device = this.#device;
    if (!device) throw new AppError('comece o login primeiro', 'no_login');
    try {
      const token = await pollDeviceToken({
        clientId: this.#settings.githubClientId,
        device: device.code,
        webUrl: this.#endpoints().webUrl,
        fetch: this.#fetch,
        signal: device.abort.signal,
      });
      await this.#storeToken(token.accessToken);
    } finally {
      if (this.#device === device) this.#device = null;
    }
    return this.githubStatus();
  }

  async cancelDeviceLogin(): Promise<void> {
    this.#device?.abort.abort();
    this.#device = null;
  }

  async saveToken(token: string): Promise<GitHubStatus> {
    const clean = token.trim();
    if (!clean || /\s/.test(clean)) throw new AppError('token inválido', 'invalid');
    const { apiUrl, graphqlUrl } = this.#endpoints();
    const viewer = await getViewer(new GitHub({ token: clean, fetch: this.#fetch, apiUrl, graphqlUrl }));
    await this.#storeToken(clean);
    this.#viewer = viewer.login;
    return this.githubStatus();
  }

  async logout(): Promise<GitHubStatus> {
    await unlink(this.#tokenFile).catch(() => undefined);
    this.#token = null;
    this.#viewer = null;
    this.#repository = null;
    return this.githubStatus();
  }

  async connectRepository(repository: string, vaultPath: string): Promise<GitHubStatus> {
    const ref = parseRepo(repository);
    const repo = await getRepository(this.#gh(), ref);
    await this.saveSettings({ repository: `${ref.owner}/${ref.name}`, vaultPath: cleanRelative(vaultPath) });
    this.#repository = { nameWithOwner: repo.nameWithOwner, defaultBranch: repo.defaultBranch, private: repo.private, canPush: repo.canPush, url: repo.htmlUrl };
    return this.githubStatus();
  }

  async downloadVault(): Promise<VaultSummary> {
    const gh = this.#gh();
    const ref = this.#repoRef();
    const existing = await this.#currentWorkspace();
    const progress = (message: string) => this.#progress({ scope: 'download', done: 0, total: 0, message });
    let workspace: Workspace;
    if (existing) {
      // Já existe: atualizar preserva o que não foi publicado.
      await this.#refresh(existing, gh, progress);
      workspace = existing;
    } else {
      const repo = this.#repository ?? (await this.githubStatus()).repository;
      if (!repo) throw new AppError('não consegui ler o repositório', 'not_found');
      workspace = await Workspace.download({
        gh,
        repo: ref,
        host: this.#settings.githubHost,
        branch: repo.defaultBranch,
        vaultPath: this.#settings.vaultPath,
        dir: workspaceDir(this.#userData, this.#settings.githubHost, ref),
        onProgress: progress,
      });
    }
    return this.openVault(workspace.vaultRoot);
  }

  async #refresh(workspace: Workspace, gh: GitHub, progress: (message: string) => void): Promise<RefreshOutcome> {
    const result = await workspace.refresh(gh, progress);
    const changed = result.plan.takeRemote.length + result.plan.deleteLocal.length > 0;
    const regenerated = changed || result.plan.regenerate.length > 0;
    if (regenerated) await writeGenerated(workspace.vaultRoot);
    return {
      commit: result.head,
      updated: [...result.plan.takeRemote, ...result.plan.deleteLocal],
      kept: result.plan.keepLocal,
      conflicts: result.plan.conflicts,
      regenerated,
      proposalClosed: result.proposalClosed,
    };
  }

  async refreshWorkspace(): Promise<RefreshOutcome> {
    const workspace = await this.#currentWorkspace();
    if (!workspace) throw new AppError('baixe o vault do GitHub primeiro', 'no_workspace');
    return this.#refresh(workspace, this.#gh(), (message) => this.#progress({ scope: 'download', done: 0, total: 0, message }));
  }

  async resolveConflict(path: string, keep: 'local' | 'remote'): Promise<GitHubStatus> {
    const workspace = await this.#currentWorkspace();
    if (!workspace) throw new AppError('baixe o vault do GitHub primeiro', 'no_workspace');
    await workspace.resolveConflict(path, keep === 'remote' ? 'remote' : 'local');
    return this.githubStatus();
  }

  async publish(request: { title: string; description: string }): Promise<PublishOutcome> {
    const title = request.title.trim();
    if (!title) throw new AppError('dê um título à proposta', 'invalid');
    const workspace = await this.#currentWorkspace();
    if (!workspace || !this.#vault || resolve(this.#vault.root) !== resolve(workspace.vaultRoot)) {
      throw new AppError('abra o vault baixado do GitHub para publicar', 'no_workspace');
    }
    if (workspace.state.conflicts.length > 0) {
      return { status: 'needs_refresh', reason: 'resolva os conflitos com a versão do GitHub antes de publicar', conflicts: workspace.state.conflicts };
    }
    const gh = this.#gh();
    this.#progress({ scope: 'publish', done: 0, total: 3, message: 'validando o vault' });
    const summary = await this.#summary();
    if (summary.counts.errors > 0) {
      return {
        status: 'blocked',
        reason: `o vault tem ${summary.counts.errors} erros de validação; corrija antes de publicar`,
        findings: summary.findings.filter((finding) => finding.level === 'error'),
      };
    }
    const changes = await workspace.changes();
    const sources: SourceVersion[] = [];
    for (const path of [...changes.added, ...changes.modified]) {
      if (!/\.okfbro\/sources\/[^/]+\.yaml$/.test(path)) continue;
      const record = readSourceRecord(await readFile(join(workspace.filesDir, ...path.split('/')), 'utf8'));
      if (record) sources.push(record);
    }
    const body = buildPullRequestBody({
      description: request.description,
      changes,
      sources,
      validation: { errors: summary.counts.errors, warnings: summary.counts.warnings },
      appVersion: app.getVersion(),
    });
    this.#progress({ scope: 'publish', done: 1, total: 3, message: 'criando a branch e o commit' });
    this.#viewer ??= (await getViewer(gh)).login;
    const result = await workspace.publish({ gh, login: this.#viewer, title, body, commitBody: request.description || undefined });
    this.#progress({ scope: 'publish', done: 3, total: 3, message: 'pronto' });
    switch (result.status) {
      case 'nothing_to_publish':
        return result;
      case 'needs_refresh':
        return { status: 'needs_refresh', reason: result.reason, conflicts: result.conflicts };
      case 'published':
        return {
          status: 'published',
          url: result.pullRequest.url,
          number: result.pullRequest.number,
          branch: result.branch,
          draft: result.pullRequest.draft,
          draftFallback: result.draftFallback,
        };
      case 'updated':
        return {
          status: 'updated',
          url: result.pullRequest.url,
          number: result.pullRequest.number,
          branch: result.branch,
          draft: result.pullRequest.draft,
          draftFallback: false,
        };
    }
  }

  async listBranches(): Promise<BranchStatus[]> {
    const repo = this.#repository ?? (await this.githubStatus()).repository;
    if (!repo) throw new AppError('escolha o repositório do vault', 'no_repository');
    return listBranches(this.#gh(), this.#repoRef(), repo.defaultBranch);
  }

  async deleteBranch(name: string): Promise<void> {
    const branches = await this.listBranches();
    const branch = branches.find((item) => item.name === name);
    if (!branch) throw new AppError(`a branch ${name} não existe`, 'not_found');
    if (branch.category === 'default') throw new AppError('a branch padrão não pode ser apagada', 'forbidden');
    if (branch.category === 'open') throw new AppError('esta branch tem um PR aberto; feche o PR antes', 'forbidden');
    if (branch.aheadBy > 0 && branch.pullRequest?.state !== 'MERGED') {
      throw new AppError(`esta branch tem ${branch.aheadBy} commits que não estão na branch padrão`, 'forbidden');
    }
    await deleteBranch(this.#gh(), this.#repoRef(), name);
  }

  async openExternal(url: string): Promise<void> {
    if (!/^https:\/\//.test(url)) throw new AppError('endereço não permitido', 'forbidden');
    await shell.openExternal(url);
  }

  // ---------- diagnóstico ----------

  async runDiagnostics(): Promise<DiagnosticsReport> {
    const checks: DiagnosticCheck[] = [];
    const add = (name: string, ok: boolean | null, detail: string) => checks.push({ name, ok, detail });
    const info = await this.appInfo();
    add('App', null, `OKFBro ${info.version}, Electron ${info.electron}, Chromium ${info.chrome}, Node ${info.node}, ${info.platform}/${info.arch}`);

    if (this.#worker) {
      try {
        const worker = await workerApi(this.#worker).info();
        const engines = Object.entries(worker.engines)
          .map(([name, engine]) => `${name}: ${engine.available ? 'disponível' : 'não instalado'}`)
          .join(', ');
        const where = worker.executable ? ` em ${worker.executable}` : '';
        add('Worker Python', true, `worker ${worker.worker}, Python ${worker.python}${where}; ${engines}`);
      } catch (error) {
        add('Worker Python', false, errorPayload(error).message);
      }
    } else {
      add('Worker Python', false, 'executável do Python não encontrado');
    }

    const { apiUrl } = this.#endpoints();
    try {
      add('Proxy', null, `${apiUrl} → ${await withTimeout(session.defaultSession.resolveProxy(apiUrl), 10_000, 'a consulta ao proxy')}`);
    } catch (error) {
      add('Proxy', false, errorPayload(error).message);
    }

    try {
      const started = Date.now();
      const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'okfbro' };
      if (this.#token) headers.Authorization = `Bearer ${this.#token}`;
      const response = await withTimeout(net.fetch(`${apiUrl}/rate_limit`, { headers }), 15_000, 'a API do GitHub');
      const body = (await response.json().catch(() => ({}))) as { resources?: { core?: { remaining?: number; limit?: number } } };
      const core = body.resources?.core;
      add(
        'API do GitHub',
        response.ok,
        `HTTP ${response.status} em ${Date.now() - started} ms${core ? `; ${core.remaining}/${core.limit} pedidos restantes nesta hora` : ''}`,
      );
    } catch (error) {
      add('API do GitHub', false, `sem conexão: ${errorPayload(error).message}`);
    }

    if (this.#token) {
      try {
        add('Login', true, `conectado como @${(await getViewer(this.#gh())).login}`);
      } catch (error) {
        add('Login', false, errorPayload(error).message);
      }
    } else {
      add('Login', null, 'sem login');
    }

    if (this.#settings.repository && this.#token) {
      try {
        const repo = await getRepository(this.#gh(), this.#repoRef());
        add('Repositório', repo.canPush, `${repo.nameWithOwner}, branch padrão ${repo.defaultBranch}${repo.canPush ? '' : '; sem permissão de escrita'}`);
      } catch (error) {
        add('Repositório', false, errorPayload(error).message);
      }
    }

    const vaultAvailable = await withTimeout(safeStorage.isAsyncEncryptionAvailable(), 10_000, 'o cofre de senhas').catch(() => false);
    add('Cofre de senhas', vaultAvailable, vaultAvailable ? 'disponível para guardar o token' : 'indisponível: o login não fica guardado');
    add('Pasta do app', null, info.userData);

    const text = checks.map((check) => `${check.ok === true ? '[ok]' : check.ok === false ? '[falha]' : '[info]'} ${check.name}: ${check.detail}`).join('\n');
    return { checks, text };
  }

  // ---------- teste de fumaça ----------

  /**
   * Qual Python o app abriu. `bundled` só é verdadeiro no app empacotado,
   * quando o comando e o executável que o próprio Python informa ficam dentro
   * de `resources/` (o Python embutido, nunca o venv de desenvolvimento).
   */
  async #workerSummary(): Promise<Record<string, unknown>> {
    const info = await this.#api().info();
    const command = this.#workerCommand?.command ?? '';
    const resources = process.resourcesPath;
    const bundled =
      app.isPackaged && within(resources, command) && (info.executable === undefined || within(resources, info.executable));
    return {
      command,
      bundled,
      python: info.python,
      executable: info.executable,
      pypdfium2: info.engines.basic?.pypdfium2,
      pdfium: info.engines.basic?.pdfium,
    };
  }

  /** Roda o ciclo principal sem janela: abrir vault, converter, auditar, salvar e validar. */
  async smoke(options: { vault: string; document: string; scanned?: string; onStage?: (name: string) => void }): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    const stage = (name: string) => options.onStage?.(name);
    {
      stage('conferindo o Python embutido');
      out.worker = await this.#workerSummary();
      stage('abrindo o vault de teste');
      const vault = await this.openVault(options.vault);
      out.vault = { files: vault.files, concepts: vault.concepts.length, errors: vault.counts.errors };
      stage('lendo o PDF digital');
      const info = await this.inspectDocument(options.document);
      out.document = { pages: info.pages, date: info.documentDate, title: info.title };
      stage('convertendo o PDF digital');
      const session = await this.convertDocument({ path: options.document, folder: 'arquitetura', title: info.title ?? 'Documento' });
      out.conversion = { slug: session.slug, verdict: session.audit.verdict, coverage: session.audit.coverage, figures: session.result.figures.length };
      if (options.scanned) {
        // Página digitalizada: o OCR do pacote precisa ler a página, com os acentos.
        stage('convertendo a página digitalizada (OCR)');
        const scan = await this.convertDocument({ path: options.scanned, folder: 'digitalizado', title: 'Digitalizado' });
        const read = scan.result.ocr?.pages[0];
        out.scanned = {
          verdict: scan.audit.verdict,
          pages: scan.result.ocr?.pages.length ?? 0,
          confidence: read?.confidence ?? null,
          accents: (read?.text ?? '').includes('transações'),
        };
      }
      stage('desenhando a página');
      const page = await this.renderPage(session.id, 1);
      out.pageImage = page.length;
      stage('salvando e validando o vault');
      const saved = await this.saveDocument({
        sessionId: session.id,
        folder: 'arquitetura',
        type: this.#settings.defaultType,
        title: info.title ?? 'Documento',
        description: 'Documento convertido no teste de fumaça.',
        tags: ['teste'],
        documentDate: info.documentDate,
        markdown: session.result.markdown,
        storeSource: true,
      });
      out.saved = { concept: saved.conceptPath, written: saved.written.length, errors: saved.summary.counts.errors, warnings: saved.summary.counts.warnings };
      out.findings = saved.summary.findings.filter((finding) => finding.level !== 'info');
      stage('conferindo o diagnóstico');
      out.diagnostics = (await this.runDiagnostics()).checks.map((check) => `${check.name}: ${check.ok}`);
      out.files = await readdir(join(options.vault, 'arquitetura'));
      return out;
    }
  }
}
