import { useCallback, useEffect, useState } from 'react';
import type { BranchStatus, DeviceLogin, PublishOutcome } from '../../../shared/api';
import { useApi } from '../api';
import { Badge, Button, Empty, Field, Icon, ScreenHead, type Tone } from '../components/ui';
import { ago, moment, plural, shortSha } from '../format';
import { useApp } from '../state';

const CATEGORY: Record<BranchStatus['category'], { label: string; tone: Tone }> = {
  default: { label: 'Padrão', tone: 'ink' },
  open: { label: 'PR aberto', tone: 'blue' },
  active: { label: 'Em uso', tone: 'green' },
  stale: { label: 'Parada', tone: 'ochre' },
  merged: { label: 'Já incorporada', tone: 'muted' },
};

function canDelete(branch: BranchStatus): boolean {
  if (branch.category === 'default' || branch.category === 'open') return false;
  return branch.aheadBy === 0 || branch.pullRequest?.state === 'MERGED';
}

export function GitHubScreen({ active }: { active: boolean }) {
  const api = useApi();
  const { github: status, setGithub: setStatus, settings, setVault, attempt, notify, vault } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceLogin | null>(null);
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [repository, setRepository] = useState(settings.repository);
  const [vaultPath, setVaultPath] = useState(settings.vaultPath);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [outcome, setOutcome] = useState<PublishOutcome | null>(null);
  const [branches, setBranches] = useState<BranchStatus[] | null>(null);

  const load = useCallback(async () => {
    const next = await attempt(() => api.githubStatus());
    if (next) setStatus(next);
  }, [api, attempt, setStatus]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    await attempt(action);
    setBusy(null);
  }

  async function login() {
    setBusy('login');
    const started = await attempt(() => api.startDeviceLogin());
    if (!started) {
      setBusy(null);
      return;
    }
    setDevice(started);
    const next = await attempt(() => api.waitDeviceLogin());
    setDevice(null);
    setBusy(null);
    if (next) {
      setStatus(next);
      notify('ok', `Conectado como @${next.login}.`);
    }
  }

  const workspace = status?.workspace ?? null;
  const changes = workspace ? workspace.changes.added.length + workspace.changes.modified.length + workspace.changes.deleted.length : 0;
  const openedHere = Boolean(workspace && vault && vault.workspace && vault.root === workspace.root);

  return (
    <section className="screen" hidden={!active}>
      <ScreenHead
        eyebrow="GitHub"
        title="Propostas de mudança"
        subtitle="Nada vai direto para a branch principal: cada envio vira uma branch e um pull request em rascunho, para revisão."
      >
        <Button icon="refresh" busy={busy === 'status'} onClick={() => void run('status', load)}>
          Atualizar
        </Button>
      </ScreenHead>

      {status?.error ? (
        <div className="callout tone-red">
          <Icon name="alert" />
          <div>{status.error}</div>
        </div>
      ) : null}

      <div className="gh-grid">
        <section className="panel step">
          <span className="step-number">1</span>
          <h3>Conta</h3>
          {status?.connected ? (
            <>
              <p className="lead">
                Conectado como <strong>@{status.login ?? '…'}</strong> em {status.host}.
              </p>
              <Button small variant="ghost" icon="close" busy={busy === 'logout'} onClick={() => void run('logout', async () => setStatus(await api.logout()))}>
                Sair
              </Button>
            </>
          ) : device ? (
            <div className="device">
              <p>No navegador que abriu, cole este código (ele já está na área de transferência):</p>
              <code className="device-code">{device.userCode}</code>
              <p className="muted">
                Esperando a autorização em <a href={device.verificationUri}>{device.verificationUri}</a>…
              </p>
              <Button small variant="ghost" onClick={() => void api.cancelDeviceLogin()}>
                Cancelar
              </Button>
            </div>
          ) : (
            <>
              <p className="muted">Entre pelo navegador, com o login da empresa. O app guarda o acesso no cofre do sistema.</p>
              <div className="row">
                <Button variant="primary" icon="external" busy={busy === 'login'} disabled={!settings.githubClientId} onClick={() => void login()}>
                  Entrar com o navegador
                </Button>
                <Button variant="ghost" icon="key" onClick={() => setShowToken((value) => !value)}>
                  Usar um token
                </Button>
              </div>
              {!settings.githubClientId ? <p className="field-hint">O login pelo navegador precisa do Client ID do GitHub App da equipe, em Ajustes.</p> : null}
              {showToken ? (
                <form
                  className="token-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run('token', async () => {
                      const next = await api.saveToken(token);
                      setToken('');
                      setShowToken(false);
                      setStatus(next);
                      notify('ok', `Conectado como @${next.login}.`);
                    });
                  }}
                >
                  <Field label="Token pessoal (fine-grained)" hint="Permissões: Contents e Pull requests com leitura e escrita, só no repositório do vault.">
                    <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
                  </Field>
                  <Button variant="primary" busy={busy === 'token'} disabled={!token.trim()} type="submit">
                    Conectar
                  </Button>
                </form>
              ) : null}
            </>
          )}
        </section>

        <section className={`panel step${status?.connected ? '' : ' is-locked'}`}>
          <span className="step-number">2</span>
          <h3>Repositório do vault</h3>
          {status?.repository ? (
            <p className="lead">
              <a href={status.repository.url}>{status.repository.nameWithOwner}</a> · branch padrão <code>{status.repository.defaultBranch}</code>
              {status.repository.canPush ? null : (
                <>
                  {' '}
                  · <Badge tone="red">sem permissão de escrita</Badge>
                </>
              )}
            </p>
          ) : null}
          <form
            className="repo-form"
            onSubmit={(event) => {
              event.preventDefault();
              void run('repo', async () => setStatus(await api.connectRepository(repository, vaultPath)));
            }}
          >
            <Field label="Repositório" hint="dono/nome, ou o endereço do GitHub">
              <input value={repository} onChange={(event) => setRepository(event.target.value)} placeholder="empresa/vault-okf" disabled={!status?.connected} />
            </Field>
            <Field label="Pasta do vault no repositório" hint="Vazio se o vault é a raiz">
              <input value={vaultPath} onChange={(event) => setVaultPath(event.target.value)} placeholder="vault" disabled={!status?.connected} />
            </Field>
            <Button type="submit" busy={busy === 'repo'} disabled={!status?.connected || !repository.trim()}>
              {status?.repository ? 'Trocar' : 'Conectar'}
            </Button>
          </form>
        </section>

        <section className={`panel step step-wide${status?.repository ? '' : ' is-locked'}`}>
          <span className="step-number">3</span>
          <h3>Cópia de trabalho</h3>
          {workspace ? (
            <>
              <p className="lead">
                Baixada da <code>{workspace.branch}</code> no commit <code>{shortSha(workspace.commit)}</code>, {ago(workspace.downloadedAt)} ({moment(workspace.downloadedAt)}).
              </p>
              <div className="row">
                <Button
                  icon="sync"
                  busy={busy === 'refresh'}
                  onClick={() =>
                    void run('refresh', async () => {
                      const result = await api.refreshWorkspace();
                      setVault(await api.rescanVault().catch(() => null));
                      await load();
                      notify(
                        result.conflicts.length > 0 ? 'error' : 'ok',
                        result.updated.length === 0 && result.conflicts.length === 0
                          ? 'Já estava em dia com o GitHub.'
                          : `${plural(result.updated.length, 'arquivo atualizado', 'arquivos atualizados')}${result.conflicts.length > 0 ? `, ${plural(result.conflicts.length, 'conflito', 'conflitos')}` : ''}.`,
                      );
                      if (result.proposalClosed) notify('info', 'A proposta anterior foi fechada ou incorporada; o próximo envio abre outra.');
                    })
                  }
                >
                  Trazer novidades
                </Button>
                {!openedHere ? (
                  <Button icon="vault" busy={busy === 'open'} onClick={() => void run('open', async () => setVault(await api.openVault(workspace.root)))}>
                    Abrir no app
                  </Button>
                ) : null}
              </div>
              {workspace.conflicts.length > 0 ? (
                <div className="conflicts">
                  <h4>
                    <Icon name="alert" size={16} /> Mudaram aqui e no GitHub
                  </h4>
                  {workspace.conflicts.map((path) => (
                    <div key={path} className="conflict">
                      <code>{path}</code>
                      <Button small busy={busy === `local:${path}`} onClick={() => void run(`local:${path}`, async () => setStatus(await api.resolveConflict(path, 'local')))}>
                        Ficar com a minha
                      </Button>
                      <Button
                        small
                        busy={busy === `remote:${path}`}
                        onClick={() =>
                          void run(`remote:${path}`, async () => {
                            setStatus(await api.resolveConflict(path, 'remote'));
                            setVault(await api.rescanVault().catch(() => null));
                          })
                        }
                      >
                        Ficar com a do GitHub
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
              {changes === 0 ? (
                <p className="muted">Nenhuma mudança local desde o último envio.</p>
              ) : (
                <ul className="changes">
                  {workspace.changes.added.map((path) => (
                    <li key={path} className="change-added">
                      <span className="change-mark">+</span>
                      <code>{path}</code>
                    </li>
                  ))}
                  {workspace.changes.modified.map((path) => (
                    <li key={path} className="change-modified">
                      <span className="change-mark">~</span>
                      <code>{path}</code>
                    </li>
                  ))}
                  {workspace.changes.deleted.map((path) => (
                    <li key={path} className="change-deleted">
                      <span className="change-mark">−</span>
                      <code>{path}</code>
                    </li>
                  ))}
                </ul>
              )}
              {workspace.skipped.length > 0 ? (
                <details className="skipped">
                  <summary>{plural(workspace.skipped.length, 'arquivo do repositório ficou de fora', 'arquivos do repositório ficaram de fora')} da cópia</summary>
                  <ul>
                    {workspace.skipped.map((item) => (
                      <li key={item.path}>
                        <code>{item.path}</code> — {item.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : (
            <>
              <p className="muted">O app baixa o vault pela API do GitHub, sem Git instalado. As mudanças ficam na cópia até você publicar.</p>
              <Button
                variant="primary"
                icon="download"
                busy={busy === 'download'}
                disabled={!status?.repository}
                onClick={() =>
                  void run('download', async () => {
                    setVault(await api.downloadVault());
                    await load();
                    notify('ok', 'Vault baixado. Ele já está aberto na aba Vault.');
                  })
                }
              >
                Baixar o vault
              </Button>
            </>
          )}
        </section>

        <section className={`panel step step-wide${workspace ? '' : ' is-locked'}`}>
          <span className="step-number">4</span>
          <h3>Publicar</h3>
          {workspace?.proposal ? (
            <p className="lead">
              Proposta aberta: <a href={workspace.proposal.url}>#{workspace.proposal.number}</a> na branch <code>{workspace.proposal.branch}</code>. Os próximos envios
              entram nela.
            </p>
          ) : null}
          {!openedHere && workspace ? <p className="field-hint">Abra a cópia do GitHub no app (botão acima) para publicar o que está nela.</p> : null}
          <form
            className="publish-form"
            onSubmit={(event) => {
              event.preventDefault();
              void run('publish', async () => {
                const result = await api.publish({ title, description });
                setOutcome(result);
                await load();
                if (result.status === 'published' || result.status === 'updated') {
                  setTitle('');
                  setDescription('');
                }
              });
            }}
          >
            <Field label={workspace?.proposal ? 'Resumo deste envio' : 'Título da proposta'}>
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Converte o documento de arquitetura do Sistema X" />
            </Field>
            <Field label="Descrição" hint="Vai no corpo do PR, com a lista de mudanças, as fontes e o resultado da validação.">
              <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
            </Field>
            <Button
              type="submit"
              variant="primary"
              icon="upload"
              busy={busy === 'publish'}
              disabled={!workspace || !openedHere || changes === 0 || !title.trim() || workspace.conflicts.length > 0}
            >
              {workspace?.proposal ? `Enviar para a proposta #${workspace.proposal.number}` : 'Abrir proposta'}
            </Button>
          </form>
          {outcome ? (
            <div className={`outcome tone-${outcome.status === 'published' || outcome.status === 'updated' ? 'green' : outcome.status === 'nothing_to_publish' ? 'blue' : 'red'}`}>
              {outcome.status === 'published' || outcome.status === 'updated' ? (
                <>
                  <Icon name="check" />
                  <span>
                    {outcome.status === 'published' ? 'Proposta aberta' : 'Proposta atualizada'}: <a href={outcome.url}>#{outcome.number}</a> na branch <code>{outcome.branch}</code>
                    {outcome.draftFallback ? '. O repositório não aceita rascunho; o PR foi aberto normal.' : '.'}
                  </span>
                </>
              ) : outcome.status === 'nothing_to_publish' ? (
                <>
                  <Icon name="info" />
                  <span>Nada para publicar: a proposta já tem tudo o que mudou.</span>
                </>
              ) : outcome.status === 'blocked' ? (
                <>
                  <Icon name="alert" />
                  <span>
                    {outcome.reason}.{' '}
                    {outcome.findings.slice(0, 3).map((finding) => (
                      <code key={`${finding.path}:${finding.code}:${finding.line}`}>
                        {finding.path} {finding.code}
                      </code>
                    ))}
                  </span>
                </>
              ) : (
                <>
                  <Icon name="alert" />
                  <span>
                    {outcome.reason}. Use “Trazer novidades” e publique de novo.
                    {outcome.conflicts.length > 0 ? ` Arquivos: ${outcome.conflicts.join(', ')}.` : ''}
                  </span>
                </>
              )}
            </div>
          ) : null}
        </section>
      </div>

      <section className={`panel branches${status?.repository ? '' : ' is-locked'}`}>
        <div className="panel-head">
          <h3>Branches</h3>
          <span className="muted">Branches antigas confundem a equipe: as já incorporadas podem ser apagadas daqui.</span>
          <Button
            small
            icon="branch"
            busy={busy === 'branches'}
            disabled={!status?.repository}
            onClick={() => void run('branches', async () => setBranches(await api.listBranches()))}
          >
            {branches ? 'Atualizar lista' : 'Listar branches'}
          </Button>
        </div>
        {branches === null ? null : branches.length === 0 ? (
          <Empty icon="branch" title="Nenhuma branch" />
        ) : (
          <table className="ledger">
            <thead>
              <tr>
                <th>Branch</th>
                <th>Situação</th>
                <th className="num">À frente</th>
                <th className="num">Atrás</th>
                <th>Último commit</th>
                <th>Pull request</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => (
                <tr key={branch.name}>
                  <td>
                    <code>{branch.name}</code>
                  </td>
                  <td>
                    <Badge tone={CATEGORY[branch.category].tone}>{CATEGORY[branch.category].label}</Badge>
                  </td>
                  <td className="num">{branch.aheadBy}</td>
                  <td className="num">{branch.behindBy}</td>
                  <td>
                    {ago(branch.committedAt)}
                    {branch.author ? <span className="muted"> · {branch.author}</span> : null}
                  </td>
                  <td>
                    {branch.pullRequest ? (
                      <a href={branch.pullRequest.url} title={branch.pullRequest.title}>
                        #{branch.pullRequest.number}
                        {branch.pullRequest.isDraft ? ' (rascunho)' : ''}
                      </a>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td className="row-actions">
                    {canDelete(branch) ? (
                      <Button
                        small
                        variant="ghost"
                        icon="trash"
                        busy={busy === `delete:${branch.name}`}
                        onClick={() => {
                          if (!window.confirm(`Apagar a branch ${branch.name} no GitHub?`)) return;
                          void run(`delete:${branch.name}`, async () => {
                            await api.deleteBranch(branch.name);
                            setBranches((list) => list?.filter((item) => item.name !== branch.name) ?? null);
                            notify('ok', `Branch ${branch.name} apagada.`);
                          });
                        }}
                      >
                        Apagar
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
