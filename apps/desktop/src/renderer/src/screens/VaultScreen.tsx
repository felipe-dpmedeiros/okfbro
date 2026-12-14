import { useEffect, useMemo, useState } from 'react';
import type { ConceptRow, Finding } from '../../../shared/api';
import { messageOf, useApi } from '../api';
import { Badge, Button, Empty, Figure, Icon, ScreenHead, Tabs, levelLabel, levelTone, type Tone } from '../components/ui';
import { day, plural } from '../format';
import { useApp } from '../state';

const STATUS_TONE: Record<string, Tone> = { Rascunho: 'ochre', Estável: 'green', Descontinuado: 'muted' };

function splitDocument(text: string): { frontmatter: string | null; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  return match ? { frontmatter: match[1] ?? '', body: text.slice(match[0].length) } : { frontmatter: null, body: text };
}

function ConceptSheet({ concept, findings, onClose }: { concept: ConceptRow; findings: Finding[]; onClose(): void }) {
  const api = useApi();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setText(null);
    setError(null);
    api.readVaultFile(concept.path).then(
      (content) => live && setText(content),
      (caught) => live && setError(messageOf(caught)),
    );
    return () => {
      live = false;
    };
  }, [api, concept.path]);

  const parts = text === null ? null : splitDocument(text);
  return (
    <aside className="sheet" aria-label={`Conceito ${concept.title}`}>
      <div className="sheet-head">
        <div>
          <span className="eyebrow">{concept.type}</span>
          <h2>{concept.title}</h2>
          <code className="path">{concept.path}</code>
        </div>
        <Button variant="ghost" icon="close" small onClick={onClose} aria-label="Fechar" />
      </div>
      <dl className="sheet-facts">
        <div>
          <dt>Situação</dt>
          <dd>{concept.status || '—'}</dd>
        </div>
        <div>
          <dt>Confiança</dt>
          <dd>{concept.trust}</dd>
        </div>
        <div>
          <dt>Data do documento</dt>
          <dd>{day(concept.sourceDate)}</dd>
        </div>
        {concept.freshness ? (
          <div>
            <dt>Prazo</dt>
            <dd>{concept.freshness}</dd>
          </div>
        ) : null}
      </dl>
      {findings.length > 0 ? (
        <ul className="sheet-findings">
          {findings.map((finding, index) => (
            <li key={index}>
              <Badge tone={levelTone(finding.level)}>{finding.code}</Badge>
              <span>
                {finding.message}
                {finding.line ? <em> (linha {finding.line})</em> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="sheet-paper">
        {error ? <p className="error-text">{error}</p> : null}
        {parts === null && !error ? <div className="skeleton-lines" /> : null}
        {parts?.frontmatter ? <pre className="sheet-frontmatter">{parts.frontmatter}</pre> : null}
        {parts ? <pre className="sheet-body">{parts.body}</pre> : null}
      </div>
    </aside>
  );
}

export function VaultScreen({ active }: { active: boolean }) {
  const api = useApi();
  const { vault, setVault, attempt, go, notify } = useApp();
  const [tab, setTab] = useState<'concepts' | 'findings'>('concepts');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [folder, setFolder] = useState('');
  const [levels, setLevels] = useState<Record<string, boolean>>({ error: true, warning: true, info: false });
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const findingsByPath = useMemo(() => {
    const map = new Map<string, Finding[]>();
    for (const finding of vault?.findings ?? []) {
      const list = map.get(finding.path) ?? [];
      list.push(finding);
      map.set(finding.path, list);
    }
    return map;
  }, [vault]);

  const concepts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (vault?.concepts ?? []).filter((concept) => {
      if (type && concept.type !== type) return false;
      if (status && concept.status !== status) return false;
      if (folder && !concept.path.startsWith(`${folder}/`)) return false;
      if (!needle) return true;
      return [concept.title, concept.path, concept.description, ...concept.tags].some((value) => value.toLowerCase().includes(needle));
    });
  }, [vault, query, type, status, folder]);

  const findingGroups = useMemo(() => {
    const groups: { path: string; items: Finding[] }[] = [];
    for (const [path, items] of findingsByPath) {
      const visible = items.filter((item) => levels[item.level]);
      if (visible.length > 0) groups.push({ path, items: visible });
    }
    // Arquivos com erro primeiro: é o que bloqueia a publicação.
    const weight = (group: { items: Finding[] }) => Math.min(...group.items.map((item) => (item.level === 'error' ? 0 : item.level === 'warning' ? 1 : 2)));
    return groups.sort((a, b) => weight(a) - weight(b));
  }, [findingsByPath, levels]);

  async function run(name: string, action: () => Promise<void>) {
    setBusy(name);
    await attempt(action);
    setBusy(null);
  }

  if (!vault) {
    return (
      <section className="screen" hidden={!active}>
        <ScreenHead eyebrow="Vault" title="Abra um vault para começar" subtitle="O vault é a pasta com os conceitos OKF: um arquivo .md por documento, com index.md e log.md." />
        <div className="start-grid">
          <button type="button" className="start-card" onClick={() => void run('open', async () => setVault(await api.chooseVault()))}>
            <Icon name="folder" size={26} />
            <strong>Abrir uma pasta</strong>
            <span>Um vault que já está no seu computador.</span>
          </button>
          <button type="button" className="start-card" onClick={() => go('github')}>
            <Icon name="branch" size={26} />
            <strong>Baixar do GitHub</strong>
            <span>Sem instalar o Git: o app baixa uma cópia e publica as mudanças como proposta.</span>
          </button>
        </div>
      </section>
    );
  }

  const pending = vault.generated.indexes.length + vault.generated.logs.length;
  const selectedConcept = vault.concepts.find((concept) => concept.path === selected) ?? null;
  const statuses = [...new Set(vault.concepts.map((concept) => concept.status).filter(Boolean))].sort();

  return (
    <section className="screen" hidden={!active}>
      <ScreenHead
        eyebrow={vault.workspace ? 'Vault · cópia do GitHub' : 'Vault · pasta local'}
        title={vault.label}
        subtitle={<code className="path">{vault.root}</code>}
      >
        <Button icon="folder" onClick={() => void run('open', async () => setVault((await api.chooseVault()) ?? vault))} busy={busy === 'open'}>
          Abrir outro
        </Button>
        <Button
          icon="refresh"
          onClick={() =>
            void run('scan', async () => {
              setVault(await api.rescanVault());
              notify('ok', 'Vault lido de novo.');
            })
          }
          busy={busy === 'scan'}
        >
          Ler de novo
        </Button>
      </ScreenHead>

      <div className="figures reveal">
        <Figure value={vault.concepts.length} label="Conceitos" />
        <Figure value={vault.counts.errors} label="Erros" tone={vault.counts.errors > 0 ? 'red' : 'green'} />
        <Figure value={vault.counts.warnings} label="Avisos" tone={vault.counts.warnings > 0 ? 'ochre' : undefined} />
        <Figure value={vault.folders.filter(Boolean).length} label="Pastas" />
        <Figure value={vault.okfVersion ? `v${vault.okfVersion}` : '—'} label="Versão OKF" />
      </div>

      {pending > 0 || vault.generated.fragments > 0 ? (
        <div className="callout tone-ochre">
          <Icon name="pen" />
          <div>
            <strong>Índice e log desatualizados.</strong>{' '}
            {[
              vault.generated.indexes.length > 0 ? plural(vault.generated.indexes.length, 'índice para gerar', 'índices para gerar') : null,
              vault.generated.fragments > 0 ? plural(vault.generated.fragments, 'mudança para registrar no log', 'mudanças para registrar no log') : null,
            ]
              .filter(Boolean)
              .join(' e ')}
            . O app escreve os dois; ninguém precisa editar à mão.
            {vault.generated.problems.length > 0 ? <div className="callout-detail">{vault.generated.problems.join(' · ')}</div> : null}
          </div>
          <Button
            variant="primary"
            busy={busy === 'generate'}
            onClick={() =>
              void run('generate', async () => {
                setVault(await api.writeGenerated());
                notify('ok', 'Índice e log atualizados.');
              })
            }
          >
            Gerar agora
          </Button>
        </div>
      ) : null}

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'concepts', label: <>Conceitos <span className="tab-count">{vault.concepts.length}</span></> },
          {
            value: 'findings',
            label: (
              <>
                Validação <span className={`tab-count${vault.counts.errors > 0 ? ' tone-red' : ''}`}>{vault.counts.errors + vault.counts.warnings}</span>
              </>
            ),
          },
        ]}
      />

      {tab === 'concepts' ? (
        <div className={`split${selectedConcept ? ' has-sheet' : ''}`}>
          <div className="panel">
            <div className="filters">
              <label className="search">
                <Icon name="search" size={16} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por título, pasta ou tag" />
              </label>
              <select value={folder} onChange={(event) => setFolder(event.target.value)} aria-label="Pasta">
                <option value="">Todas as pastas</option>
                {vault.folders.filter(Boolean).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Tipo">
                <option value="">Todos os tipos</option>
                {vault.types.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Situação">
                <option value="">Qualquer situação</option>
                {statuses.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            {concepts.length === 0 ? (
              <p className="muted pad">Nenhum conceito com esses filtros.</p>
            ) : (
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Tipo</th>
                    <th>Situação</th>
                    <th className="optional">Confiança</th>
                    <th className="num">Documento de</th>
                  </tr>
                </thead>
                <tbody>
                  {concepts.map((concept) => {
                    const issues = findingsByPath.get(concept.path)?.filter((finding) => finding.level !== 'info') ?? [];
                    return (
                      <tr
                        key={concept.path}
                        className={concept.path === selected ? 'is-selected' : undefined}
                        onClick={() => setSelected(concept.path === selected ? null : concept.path)}
                      >
                        <td>
                          <span className="row-title">
                            {concept.title}
                            {issues.length > 0 ? (
                              <Badge tone={issues.some((finding) => finding.level === 'error') ? 'red' : 'ochre'} title="Achados da validação">
                                {issues.length}
                              </Badge>
                            ) : null}
                          </span>
                          <code className="row-path">{concept.path}</code>
                        </td>
                        <td>{concept.type}</td>
                        <td>{concept.status ? <Badge tone={STATUS_TONE[concept.status] ?? 'ink'}>{concept.status}</Badge> : <span className="muted">—</span>}</td>
                        <td className="muted optional">{concept.trust}</td>
                        <td className="num">{day(concept.sourceDate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {selectedConcept ? (
            <ConceptSheet concept={selectedConcept} findings={findingsByPath.get(selectedConcept.path) ?? []} onClose={() => setSelected(null)} />
          ) : null}
        </div>
      ) : (
        <div className="panel">
          <div className="filters">
            {(['error', 'warning', 'info'] as const).map((level) => (
              <label key={level} className={`chip tone-${levelTone(level)}${levels[level] ? ' is-on' : ''}`}>
                <input type="checkbox" checked={levels[level] ?? false} onChange={(event) => setLevels({ ...levels, [level]: event.target.checked })} />
                {level === 'error' ? 'Erros' : level === 'warning' ? 'Avisos' : 'Notas'}
                <span className="chip-count">{vault.counts[level === 'error' ? 'errors' : level === 'warning' ? 'warnings' : 'info']}</span>
              </label>
            ))}
            <span className="filters-note">Regras OKF v0.3 (E, W, I) e do OKFBro (X).</span>
          </div>
          {findingGroups.length === 0 ? (
            <Empty icon="check" title="Nada a corrigir">
              <p>O vault passa na validação OKF v0.3 e nas regras do OKFBro.</p>
            </Empty>
          ) : (
            <div className="finding-groups">
              {findingGroups.map((group) => (
                <section key={group.path} className="finding-group">
                  <h3>
                    <code>{group.path === '.' ? 'vault inteiro' : group.path}</code>
                  </h3>
                  <ul>
                    {group.items.map((finding, index) => (
                      <li key={index}>
                        <Badge tone={levelTone(finding.level)}>{levelLabel(finding.level)}</Badge>
                        <code className="code">{finding.code}</code>
                        <span className="finding-message">{finding.message}</span>
                        {finding.line ? <span className="muted">linha {finding.line}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
