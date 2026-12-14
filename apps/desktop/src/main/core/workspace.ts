/**
 * Área de trabalho sem Git: uma cópia do repositório baixada pela API, com o
 * manifesto do commit de origem. O que mudou aqui é comparado com esse
 * manifesto; a publicação vira branch, commit único e PR.
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  GitHub,
  diffManifests,
  downloadTarball,
  getBranchHead,
  getPullRequest,
  gitBlobSha,
  manifestOf,
  planRefresh,
  proposalBranchName,
  publishProposal,
  snapshotFromTarball,
  type Manifest,
  type ManifestChanges,
  type ProposalChange,
  type PublishResult,
  type RefreshPlan,
  type RepoRef,
} from '@okfbro/github';
import { cleanRelative, exists, walkFiles } from './files';

export interface ProposalRecord {
  branch: string;
  number: number;
  url: string;
  /** Último commit que o app gravou na branch. */
  headCommit: string;
  /** O que cada arquivo tem na branch da proposta (null: apagado). */
  files: Record<string, string | null>;
}

export interface WorkspaceState {
  version: 1;
  host: string;
  repository: string;
  branch: string;
  vaultPath: string;
  commit: string;
  downloadedAt: string;
  manifest: Manifest;
  skipped: { path: string; reason: string }[];
  /** Arquivos que mudaram aqui e no GitHub; publicar fica bloqueado até resolver. */
  conflicts: string[];
  proposal: ProposalRecord | null;
}

const STATE_FILE = 'okfbro-workspace.json';
/** Arquivos que o sistema operacional cria sozinho e que nunca entram numa proposta. */
const JUNK = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|~\$[^/]*|[^/]*\.tmp)$/i;

export function workspaceDir(base: string, host: string, repo: RepoRef): string {
  return join(base, 'workspaces', host.replace(/[^A-Za-z0-9.-]/g, '_'), repo.owner, repo.name);
}

type Progress = (message: string) => void;

async function writeNative(root: string, path: string, data: Uint8Array): Promise<void> {
  const target = join(root, ...path.split('/'));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
}

export class Workspace {
  private constructor(
    readonly dir: string,
    public state: WorkspaceState,
  ) {}

  get filesDir(): string {
    return join(this.dir, 'files');
  }

  /** Raiz do bundle OKF dentro do repositório. */
  get vaultRoot(): string {
    return this.state.vaultPath ? join(this.filesDir, ...this.state.vaultPath.split('/')) : this.filesDir;
  }

  get repo(): RepoRef {
    const [owner = '', name = ''] = this.state.repository.split('/');
    return { owner, name };
  }

  isGenerated(path: string): boolean {
    const prefix = this.state.vaultPath ? `${this.state.vaultPath}/` : '';
    if (!path.startsWith(prefix)) return false;
    const name = path.slice(path.lastIndexOf('/') + 1);
    return name === 'index.md' || name === 'log.md';
  }

  static async load(dir: string): Promise<Workspace | null> {
    const text = await readFile(join(dir, STATE_FILE), 'utf8').catch(() => null);
    if (!text) return null;
    const state = JSON.parse(text) as WorkspaceState;
    if (state.version !== 1) return null;
    state.conflicts ??= [];
    return new Workspace(dir, state);
  }

  async save(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const temp = join(this.dir, `${STATE_FILE}.tmp`);
    await writeFile(temp, `${JSON.stringify(this.state, null, 2)}\n`, 'utf8');
    await rename(temp, join(this.dir, STATE_FILE));
  }

  /** Baixa a branch padrão inteira num .tar.gz e grava a área de trabalho do zero. */
  static async download(options: {
    gh: GitHub;
    repo: RepoRef;
    host: string;
    branch: string;
    vaultPath: string;
    dir: string;
    onProgress?: Progress;
  }): Promise<Workspace> {
    const progress = options.onProgress ?? (() => undefined);
    progress(`lendo a branch ${options.branch}`);
    const head = await getBranchHead(options.gh, options.repo, options.branch);
    if (!head) throw new Error(`a branch ${options.branch} não existe`);
    progress('baixando o repositório');
    const snapshot = snapshotFromTarball(await downloadTarball(options.gh, options.repo, head));
    progress(`gravando ${snapshot.files.size} arquivos`);
    const staging = join(options.dir, 'files.download');
    await rm(staging, { recursive: true, force: true });
    await mkdir(staging, { recursive: true });
    for (const [path, data] of snapshot.files) await writeNative(staging, path, data);
    await rm(join(options.dir, 'files'), { recursive: true, force: true });
    await rename(staging, join(options.dir, 'files'));
    const workspace = new Workspace(options.dir, {
      version: 1,
      host: options.host,
      repository: `${options.repo.owner}/${options.repo.name}`,
      branch: options.branch,
      vaultPath: cleanRelative(options.vaultPath),
      commit: head,
      downloadedAt: new Date().toISOString(),
      manifest: manifestOf(snapshot.files),
      skipped: snapshot.skipped,
      conflicts: [],
      proposal: null,
    });
    if (!(await exists(workspace.vaultRoot))) {
      throw new Error(`a pasta do vault "${options.vaultPath}" não existe no repositório`);
    }
    await workspace.save();
    return workspace;
  }

  async localManifest(): Promise<Manifest> {
    const out: Manifest = {};
    for (const path of await walkFiles(this.filesDir)) {
      if (JUNK.test(path)) continue;
      out[path] = gitBlobSha(await readFile(join(this.filesDir, ...path.split('/'))));
    }
    return out;
  }

  async changes(): Promise<ManifestChanges> {
    return diffManifests(this.state.manifest, await this.localManifest());
  }

  /**
   * Traz a branch padrão atual para a área de trabalho sem perder o que foi
   * feito aqui (merge de 3 vias por arquivo). Arquivos que mudaram dos dois
   * lados viram conflito; a versão do GitHub fica guardada para a pessoa escolher.
   */
  async refresh(gh: GitHub, onProgress?: Progress): Promise<{ head: string; plan: RefreshPlan; proposalClosed: boolean }> {
    const progress = onProgress ?? (() => undefined);
    let proposalClosed = false;
    if (this.state.proposal) {
      progress('conferindo a proposta aberta');
      const pull = await getPullRequest(gh, this.repo, this.state.proposal.number);
      if (pull.state === 'closed') {
        this.state.proposal = null;
        proposalClosed = true;
      }
    }
    const empty: RefreshPlan = { takeRemote: [], deleteLocal: [], keepLocal: [], regenerate: [], conflicts: [] };
    progress(`lendo a branch ${this.state.branch}`);
    const head = await getBranchHead(gh, this.repo, this.state.branch);
    if (!head) throw new Error(`a branch ${this.state.branch} não existe mais`);
    if (head === this.state.commit) {
      await this.save();
      return { head, plan: empty, proposalClosed };
    }
    progress('baixando a versão nova');
    const snapshot = snapshotFromTarball(await downloadTarball(gh, this.repo, head));
    const remote = manifestOf(snapshot.files);
    const plan = planRefresh(this.state.manifest, await this.localManifest(), remote, (path) => this.isGenerated(path));
    progress('aplicando as mudanças');
    for (const path of plan.takeRemote) {
      const data = snapshot.files.get(path);
      if (data) await writeNative(this.filesDir, path, data);
    }
    for (const path of plan.deleteLocal) await rm(join(this.filesDir, ...path.split('/')), { force: true });
    const conflictDir = join(this.dir, 'conflicts');
    await rm(conflictDir, { recursive: true, force: true });
    for (const path of plan.conflicts) {
      const data = snapshot.files.get(path);
      if (data) await writeNative(conflictDir, path, data);
    }
    this.state.commit = head;
    this.state.manifest = remote;
    this.state.skipped = snapshot.skipped;
    this.state.downloadedAt = new Date().toISOString();
    this.state.conflicts = plan.conflicts;
    await this.save();
    return { head, plan, proposalClosed };
  }

  /** Resolve um conflito: manter a versão local ou ficar com a do GitHub. */
  async resolveConflict(path: string, keep: 'local' | 'remote'): Promise<void> {
    if (!this.state.conflicts.includes(path)) throw new Error(`não há conflito em ${path}`);
    if (keep === 'remote') {
      const saved = join(this.dir, 'conflicts', ...path.split('/'));
      if (await exists(saved)) await writeNative(this.filesDir, path, await readFile(saved));
      else await rm(join(this.filesDir, ...path.split('/')), { force: true });
    }
    this.state.conflicts = this.state.conflicts.filter((item) => item !== path);
    await this.save();
  }

  /**
   * Publica o que mudou: abre uma proposta nova ou, se já há uma aberta,
   * acrescenta um commit nela com o que mudou desde o último envio.
   */
  async publish(options: { gh: GitHub; login: string; title: string; body: string; commitBody?: string; now?: Date }): Promise<PublishResult> {
    if (this.state.conflicts.length > 0) {
      throw new Error(`resolva os conflitos antes de publicar: ${this.state.conflicts.join(', ')}`);
    }
    const local = await this.localManifest();
    const diff = diffManifests(this.state.manifest, local);
    const touched = [...diff.added, ...diff.modified, ...diff.deleted];
    const proposal = this.state.proposal;
    const paths = proposal
      ? [...new Set([...touched, ...Object.keys(proposal.files)])]
          .filter((path) => !(path in proposal.files) || (local[path] ?? null) !== proposal.files[path])
          .sort()
      : touched.sort();
    const changes: ProposalChange[] = [];
    for (const path of paths) {
      changes.push(
        local[path] === undefined ? { path } : { path, contents: new Uint8Array(await readFile(join(this.filesDir, ...path.split('/')))) },
      );
    }
    const result = await publishProposal({
      gh: options.gh,
      repo: this.repo,
      baseBranch: this.state.branch,
      baseCommit: this.state.commit,
      branch: proposalBranchName(options.login, options.title, options.now),
      changes,
      title: options.title,
      body: options.body,
      commitBody: options.commitBody,
      existing: proposal ? { branch: proposal.branch, number: proposal.number, headCommit: proposal.headCommit } : undefined,
    });
    const recorded = Object.fromEntries(paths.map((path) => [path, local[path] ?? null]));
    if (result.status === 'published') {
      this.state.proposal = {
        branch: result.branch,
        number: result.pullRequest.number,
        url: result.pullRequest.url,
        headCommit: result.commit.oid,
        files: recorded,
      };
    } else if (result.status === 'updated' && proposal) {
      proposal.headCommit = result.commit.oid;
      Object.assign(proposal.files, recorded);
    }
    await this.save();
    return result;
  }
}
