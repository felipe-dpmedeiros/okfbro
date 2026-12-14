/** Operações de repositório usadas pelo OKFBro, todas pela API (sem Git local). */
import { GitHub, GitHubError } from './http.js';

export interface RepoRef {
  owner: string;
  name: string;
}

const refPath = (branch: string) => branch.split('/').map(encodeURIComponent).join('/');
const repoPath = (repo: RepoRef) => `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;

/** Aceita `dono/repo`, `https://github.com/dono/repo(.git)` ou `git@host:dono/repo.git`. */
export function parseRepo(text: string): RepoRef {
  const cleaned = text
    .trim()
    .replace(/^git@[^:]+:/, '')
    .replace(/^https?:\/\/[^/]+\//, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  const parts = cleaned.split('/').filter(Boolean);
  const owner = parts[0];
  const name = parts[1];
  const valid = /^[A-Za-z0-9_.-]+$/;
  if (parts.length !== 2 || !owner || !name || !valid.test(owner) || !valid.test(name)) {
    throw new GitHubError(`repositório inválido: "${text}" (use dono/nome)`, 'invalid');
  }
  return { owner, name };
}

export interface Viewer {
  login: string;
  name: string | null;
}

export async function getViewer(gh: GitHub): Promise<Viewer> {
  const user = await gh.rest<{ login: string; name: string | null }>('GET', '/user');
  return { login: user.login, name: user.name ?? null };
}

export interface Repository extends RepoRef {
  nameWithOwner: string;
  defaultBranch: string;
  private: boolean;
  canPush: boolean;
  htmlUrl: string;
}

export async function getRepository(gh: GitHub, repo: RepoRef): Promise<Repository> {
  const data = await gh.rest<{
    full_name: string;
    default_branch: string;
    private: boolean;
    html_url: string;
    permissions?: { push?: boolean; maintain?: boolean; admin?: boolean };
  }>('GET', repoPath(repo));
  const permissions = data.permissions ?? {};
  return {
    owner: repo.owner,
    name: repo.name,
    nameWithOwner: data.full_name,
    defaultBranch: data.default_branch,
    private: data.private,
    canPush: Boolean(permissions.push || permissions.maintain || permissions.admin),
    htmlUrl: data.html_url,
  };
}

/** Commit atual de uma branch, ou null se ela não existe. */
export async function getBranchHead(gh: GitHub, repo: RepoRef, branch: string): Promise<string | null> {
  try {
    const ref = await gh.rest<{ object: { sha: string } }>('GET', `${repoPath(repo)}/git/ref/heads/${refPath(branch)}`);
    return ref.object.sha;
  } catch (error) {
    if (error instanceof GitHubError && error.kind === 'not_found') return null;
    throw error;
  }
}

export async function createBranch(gh: GitHub, repo: RepoRef, branch: string, sha: string): Promise<void> {
  await gh.rest('POST', `${repoPath(repo)}/git/refs`, { ref: `refs/heads/${branch}`, sha });
}

export async function deleteBranch(gh: GitHub, repo: RepoRef, branch: string): Promise<void> {
  await gh.rest('DELETE', `${repoPath(repo)}/git/refs/heads/${refPath(branch)}`);
}

export interface FileAddition {
  path: string;
  contents: Uint8Array;
}

export interface CommitInput {
  repo: RepoRef;
  branch: string;
  /** O commit esperado na ponta da branch. Se ela mudou, o GitHub devolve STALE_DATA. */
  expectedHeadOid: string;
  headline: string;
  body?: string;
  additions: FileAddition[];
  deletions: string[];
}

const COMMIT_MUTATION = `mutation Commit($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid url } }
}`;

/**
 * Um commit único com todos os arquivos, pela mutação `createCommitOnBranch`.
 * O GitHub assina o commit, e `expectedHeadOid` impede sobrescrever o trabalho de outra pessoa.
 */
export async function commitOnBranch(gh: GitHub, input: CommitInput): Promise<{ oid: string; url: string }> {
  const data = await gh.graphql<{ createCommitOnBranch: { commit: { oid: string; url: string } } }>(COMMIT_MUTATION, {
    input: {
      branch: { repositoryNameWithOwner: `${input.repo.owner}/${input.repo.name}`, branchName: input.branch },
      message: input.body ? { headline: input.headline, body: input.body } : { headline: input.headline },
      expectedHeadOid: input.expectedHeadOid,
      fileChanges: {
        additions: input.additions.map((file) => ({ path: file.path, contents: Buffer.from(file.contents).toString('base64') })),
        deletions: input.deletions.map((path) => ({ path })),
      },
    },
  });
  return data.createCommitOnBranch.commit;
}

export interface PullRequest {
  number: number;
  url: string;
  nodeId: string;
  title: string;
  draft: boolean;
  state: 'open' | 'closed';
  merged: boolean;
  headRef: string;
  baseRef: string;
}

interface RestPull {
  number: number;
  html_url: string;
  node_id: string;
  title: string;
  draft?: boolean;
  state: 'open' | 'closed';
  merged_at?: string | null;
  merged?: boolean;
  head: { ref: string };
  base: { ref: string };
}

function toPullRequest(pull: RestPull): PullRequest {
  return {
    number: pull.number,
    url: pull.html_url,
    nodeId: pull.node_id,
    title: pull.title,
    draft: Boolean(pull.draft),
    state: pull.state,
    merged: Boolean(pull.merged ?? pull.merged_at),
    headRef: pull.head.ref,
    baseRef: pull.base.ref,
  };
}

export async function createPullRequest(
  gh: GitHub,
  repo: RepoRef,
  input: { head: string; base: string; title: string; body: string; draft: boolean },
): Promise<PullRequest> {
  const pull = await gh.rest<RestPull>('POST', `${repoPath(repo)}/pulls`, input);
  return toPullRequest(pull);
}

export async function getPullRequest(gh: GitHub, repo: RepoRef, number: number): Promise<PullRequest> {
  return toPullRequest(await gh.rest<RestPull>('GET', `${repoPath(repo)}/pulls/${number}`));
}

/** Tira o PR do rascunho; é aí que o CODEOWNERS pede a revisão. */
export async function markReadyForReview(gh: GitHub, pullRequestNodeId: string): Promise<void> {
  await gh.graphql(
    `mutation Ready($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { number } } }`,
    { id: pullRequestNodeId },
  );
}

export interface Comparison {
  status: 'identical' | 'ahead' | 'behind' | 'diverged';
  aheadBy: number;
  behindBy: number;
  /** Arquivos que mudaram entre os dois commits (o GitHub lista no máximo 300). */
  files: string[];
  truncated: boolean;
}

export async function compareCommits(gh: GitHub, repo: RepoRef, base: string, head: string): Promise<Comparison> {
  const data = await gh.rest<{
    status: Comparison['status'];
    ahead_by: number;
    behind_by: number;
    files?: { filename: string; previous_filename?: string }[];
  }>('GET', `${repoPath(repo)}/compare/${refPath(base)}...${refPath(head)}?per_page=100`);
  const files = new Set<string>();
  for (const file of data.files ?? []) {
    files.add(file.filename);
    if (file.previous_filename) files.add(file.previous_filename);
  }
  return {
    status: data.status,
    aheadBy: data.ahead_by,
    behindBy: data.behind_by,
    files: [...files],
    truncated: (data.files?.length ?? 0) >= 300,
  };
}

/** O repositório inteiro num commit, em .tar.gz (um pedido só, sem Git). */
export async function downloadTarball(gh: GitHub, repo: RepoRef, ref: string, signal?: AbortSignal): Promise<Uint8Array> {
  const response = await gh.raw('GET', `${repoPath(repo)}/tarball/${refPath(ref)}`, { signal });
  return new Uint8Array(await response.arrayBuffer());
}

export type BranchCategory = 'default' | 'open' | 'merged' | 'stale' | 'active';

export interface BranchStatus {
  name: string;
  sha: string;
  committedAt: string | null;
  author: string | null;
  /** Commits da branch que a branch padrão não tem. */
  aheadBy: number;
  /** Commits da branch padrão que a branch não tem. */
  behindBy: number;
  pullRequest: { number: number; state: 'OPEN' | 'CLOSED' | 'MERGED'; isDraft: boolean; url: string; title: string } | null;
  category: BranchCategory;
}

const BRANCHES_QUERY = `query Branches($owner: String!, $name: String!, $base: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    refs(refPrefix: "refs/heads/", first: 100, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        target { ... on Commit { oid committedDate author { name user { login } } } }
        compare(headRef: $base) { aheadBy behindBy }
        associatedPullRequests(first: 1, orderBy: { field: CREATED_AT, direction: DESC }) {
          nodes { number state isDraft url title }
        }
      }
    }
  }
}`;

interface BranchNode {
  name: string;
  target: { oid?: string; committedDate?: string; author?: { name?: string; user?: { login?: string } | null } | null } | null;
  compare: { aheadBy: number; behindBy: number } | null;
  associatedPullRequests: { nodes: NonNullable<BranchStatus['pullRequest']>[] };
}

/**
 * Todas as branches com o que importa para não confundir antiga e nova:
 * quanto estão à frente e atrás da padrão, o PR e uma categoria.
 */
export async function listBranches(
  gh: GitHub,
  repo: RepoRef,
  defaultBranch: string,
  options: { now?: Date; staleDays?: number } = {},
): Promise<BranchStatus[]> {
  const now = options.now ?? new Date();
  const staleMs = (options.staleDays ?? 30) * 86_400_000;
  const out: BranchStatus[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const data: { repository: { refs: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: BranchNode[] } } } =
      await gh.graphql(BRANCHES_QUERY, { owner: repo.owner, name: repo.name, base: defaultBranch, cursor });
    for (const node of data.repository.refs.nodes) {
      // compare(headRef: padrão) usa esta branch como base: "ahead" é o que a padrão tem a mais.
      const aheadBy = node.compare?.behindBy ?? 0;
      const behindBy = node.compare?.aheadBy ?? 0;
      const pullRequest = node.associatedPullRequests.nodes[0] ?? null;
      const committedAt = node.target?.committedDate ?? null;
      let category: BranchCategory;
      if (node.name === defaultBranch) category = 'default';
      else if (pullRequest?.state === 'OPEN') category = 'open';
      else if (aheadBy === 0) category = 'merged';
      else if (committedAt && now.getTime() - Date.parse(committedAt) > staleMs) category = 'stale';
      else category = 'active';
      out.push({
        name: node.name,
        sha: node.target?.oid ?? '',
        committedAt,
        author: node.target?.author?.user?.login ?? node.target?.author?.name ?? null,
        aheadBy,
        behindBy,
        pullRequest,
        category,
      });
    }
    const info = data.repository.refs.pageInfo;
    if (!info.hasNextPage) break;
    cursor = info.endCursor;
  }
  const order: Record<BranchCategory, number> = { default: 0, open: 1, active: 2, stale: 3, merged: 4 };
  return out.sort((a, b) => order[a.category] - order[b.category] || (b.committedAt ?? '').localeCompare(a.committedAt ?? ''));
}
