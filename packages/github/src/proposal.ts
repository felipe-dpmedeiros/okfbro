/**
 * Publicar uma proposta: branch nova a partir da padrão, commit único com
 * todos os arquivos e PR em rascunho. Nada vai direto para a branch padrão.
 */
import { GitHub, GitHubError } from './http.js';
import {
  commitOnBranch,
  compareCommits,
  createBranch,
  createPullRequest,
  getBranchHead,
  getPullRequest,
  type PullRequest,
  type RepoRef,
} from './repo.js';

export interface ProposalChange {
  path: string;
  /** Conteúdo novo; ausente quando o arquivo é apagado. */
  contents?: Uint8Array;
}

export interface OpenProposal {
  branch: string;
  number: number;
  /** Último commit que o app gravou na branch da proposta. */
  headCommit: string;
}

export interface PublishInput {
  gh: GitHub;
  repo: RepoRef;
  baseBranch: string;
  /** Commit da branch padrão de onde a área de trabalho foi copiada. */
  baseCommit: string;
  /** Nome desejado para a branch; ganha um sufixo se já existir. */
  branch: string;
  changes: ProposalChange[];
  title: string;
  /** Corpo do PR (relatório). */
  body: string;
  /** Mensagem longa do commit. */
  commitBody?: string;
  draft?: boolean;
  /** Proposta aberta desta área de trabalho: o commit entra nela em vez de abrir outra. */
  existing?: OpenProposal;
}

export type PublishResult =
  | { status: 'nothing_to_publish' }
  | { status: 'needs_refresh'; head: string; conflicts: string[]; reason: string }
  | { status: 'published'; branch: string; commit: { oid: string; url: string }; pullRequest: PullRequest; draftFallback: boolean }
  | { status: 'updated'; branch: string; commit: { oid: string; url: string }; pullRequest: PullRequest };

function split(changes: ProposalChange[]) {
  return {
    additions: changes
      .filter((change): change is Required<ProposalChange> => change.contents !== undefined)
      .map((change) => ({ path: change.path, contents: change.contents })),
    deletions: changes.filter((change) => change.contents === undefined).map((change) => change.path),
  };
}

async function freeBranchName(gh: GitHub, repo: RepoRef, wanted: string): Promise<string> {
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const name = attempt === 1 ? wanted : `${wanted}-${attempt}`;
    if ((await getBranchHead(gh, repo, name)) === null) return name;
  }
  throw new GitHubError(`não achei um nome livre para a branch ${wanted}`, 'conflict');
}

export async function publishProposal(input: PublishInput): Promise<PublishResult> {
  const { gh, repo } = input;
  if (input.changes.length === 0) return { status: 'nothing_to_publish' };
  const { additions, deletions } = split(input.changes);
  const headline = input.title;

  if (input.existing) {
    try {
      const commit = await commitOnBranch(gh, {
        repo,
        branch: input.existing.branch,
        expectedHeadOid: input.existing.headCommit,
        headline,
        body: input.commitBody,
        additions,
        deletions,
      });
      return {
        status: 'updated',
        branch: input.existing.branch,
        commit,
        pullRequest: await getPullRequest(gh, repo, input.existing.number),
      };
    } catch (error) {
      if (error instanceof GitHubError && error.kind === 'stale') {
        throw new GitHubError(
          'a proposta mudou no GitHub depois do último envio (alguém fez um commit nela); atualize antes de enviar de novo',
          'stale',
          error.status,
          error.details,
        );
      }
      throw error;
    }
  }

  const head = await getBranchHead(gh, repo, input.baseBranch);
  if (!head) throw new GitHubError(`a branch ${input.baseBranch} não existe mais`, 'not_found');
  if (head !== input.baseCommit) {
    // A branch padrão andou: só segue se ninguém mexeu nos mesmos arquivos.
    const comparison = await compareCommits(gh, repo, input.baseCommit, head);
    if (comparison.status !== 'ahead' || comparison.truncated) {
      return {
        status: 'needs_refresh',
        head,
        conflicts: [],
        reason: comparison.truncated ? 'a branch padrão mudou demais desde a cópia' : 'o histórico da branch padrão foi reescrito',
      };
    }
    const changedThere = new Set(comparison.files);
    const conflicts = input.changes.map((change) => change.path).filter((path) => changedThere.has(path));
    if (conflicts.length > 0) {
      return { status: 'needs_refresh', head, conflicts, reason: 'os mesmos arquivos mudaram na branch padrão' };
    }
  }

  const branch = await freeBranchName(gh, repo, input.branch);
  await createBranch(gh, repo, branch, head);
  const commit = await commitOnBranch(gh, {
    repo,
    branch,
    expectedHeadOid: head,
    headline,
    body: input.commitBody,
    additions,
    deletions,
  });

  const wantDraft = input.draft ?? true;
  let draftFallback = false;
  let pullRequest: PullRequest;
  try {
    pullRequest = await createPullRequest(gh, repo, { head: branch, base: input.baseBranch, title: input.title, body: input.body, draft: wantDraft });
  } catch (error) {
    // Repositórios privados em planos sem rascunho recusam draft: abre um PR normal.
    if (wantDraft && error instanceof GitHubError && error.kind === 'invalid' && /draft/i.test(error.message)) {
      pullRequest = await createPullRequest(gh, repo, { head: branch, base: input.baseBranch, title: input.title, body: input.body, draft: false });
      draftFallback = true;
    } else {
      throw error;
    }
  }
  return { status: 'published', branch, commit, pullRequest, draftFallback };
}

/** Nome de branch de proposta: `proposals/<login>/<data>-<assunto>`. */
export function proposalBranchName(login: string, title: string, now = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  const slug =
    title
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'proposta';
  const user = login.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  return `proposals/${user}/${date}-${slug}`;
}
