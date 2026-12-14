import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppInfo, GitHubStatus, ProgressEvent, Settings, VaultSummary } from '../../shared/api';
import { messageOf, useApi } from './api';
import { Icon, type IconName } from './components/ui';
import { GitHubScreen } from './screens/GitHubScreen';
import { ImportScreen } from './screens/ImportScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { VaultScreen } from './screens/VaultScreen';
import { AppContext, type AppState, type Notice, type QueueItem, type Screen } from './state';

const NAV: { screen: Screen; icon: IconName; label: string; hint: string }[] = [
  { screen: 'vault', icon: 'vault', label: 'Vault', hint: 'Conceitos e validação' },
  { screen: 'import', icon: 'import', label: 'Importar', hint: 'PDF e Word para OKF' },
  { screen: 'github', icon: 'branch', label: 'GitHub', hint: 'Propostas e branches' },
  { screen: 'settings', icon: 'sliders', label: 'Ajustes', hint: 'Conexão e diagnóstico' },
];

const SCOPE_LABEL: Record<ProgressEvent['scope'], string> = {
  convert: 'Conversão',
  download: 'GitHub',
  publish: 'Publicação',
};

export function App({ initialSettings, info }: { initialSettings: Settings; info: AppInfo | null }) {
  const api = useApi();
  const [screen, setScreen] = useState<Screen>(() => {
    const hash = window.location.hash.slice(1);
    return NAV.some((item) => item.screen === hash) ? (hash as Screen) : 'vault';
  });
  const [settings, setSettings] = useState(initialSettings);
  const [vault, setVault] = useState<VaultSummary | null>(null);
  const [github, setGithub] = useState<GitHubStatus | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [booted, setBooted] = useState(false);
  const counter = useRef(0);
  const progressTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((tone: Notice['tone'], text: string) => {
    const id = ++counter.current;
    setNotices((list) => [...list.slice(-3), { id, tone, text }]);
    window.setTimeout(() => setNotices((list) => list.filter((notice) => notice.id !== id)), tone === 'error' ? 9000 : 4500);
  }, []);

  const attempt = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await action();
      } catch (error) {
        notify('error', messageOf(error));
        return undefined;
      }
    },
    [notify],
  );

  // Links para o GitHub abrem no navegador do sistema, nunca dentro do app.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      const href = anchor?.getAttribute('href') ?? '';
      if (!/^https:\/\//.test(href)) return;
      event.preventDefault();
      void attempt(() => api.openExternal(href));
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [api, attempt]);

  useEffect(() => {
    let live = true;
    api
      .currentVault()
      .catch(() => null)
      .then((summary) => {
        if (!live) return;
        setVault(summary);
        setBooted(true);
      });
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(
    () =>
      api.onProgress((event) => {
        window.clearTimeout(progressTimer.current);
        setProgress(event);
        if (event.total > 0 && event.done >= event.total) {
          progressTimer.current = window.setTimeout(() => setProgress(null), 1200);
        } else {
          progressTimer.current = window.setTimeout(() => setProgress(null), 60_000);
        }
      }),
    [api],
  );

  const state = useMemo<AppState>(
    () => ({ settings, setSettings, vault, setVault, github, setGithub, queue, setQueue, go: setScreen, notify, attempt }),
    [settings, vault, github, queue, notify, attempt],
  );

  const waiting = queue.filter((item) => item.status === 'ready' || item.status === 'review').length;
  const badges: Partial<Record<Screen, { text: string; tone: string } | null>> = {
    vault: vault && vault.counts.errors > 0 ? { text: String(vault.counts.errors), tone: 'red' } : null,
    import: waiting > 0 ? { text: String(waiting), tone: 'paper' } : null,
    github: github?.workspace
      ? (() => {
          const changes = github.workspace.changes;
          const total = changes.added.length + changes.modified.length + changes.deleted.length;
          return total > 0 ? { text: String(total), tone: 'paper' } : null;
        })()
      : null,
  };

  return (
    <AppContext.Provider value={state}>
      <div className="shell">
        <aside className="spine">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              OK
            </span>
            <div>
              <div className="brand-name">OKFBro</div>
              <div className="brand-tag">Documentos em OKF, com conferência</div>
            </div>
          </div>
          <nav className="nav" aria-label="Seções">
            {NAV.map((item, index) => {
              const badge = badges[item.screen];
              return (
                <button
                  key={item.screen}
                  type="button"
                  className={`nav-item${screen === item.screen ? ' is-active' : ''}`}
                  onClick={() => setScreen(item.screen)}
                  aria-current={screen === item.screen ? 'page' : undefined}
                  title={`${item.label}: ${item.hint}`}
                >
                  <span className="nav-number">{String(index + 1).padStart(2, '0')}</span>
                  <Icon name={item.icon} />
                  <span className="nav-text">
                    <span className="nav-label">{item.label}</span>
                    <span className="nav-hint">{item.hint}</span>
                  </span>
                  {badge ? <span className={`nav-badge tone-${badge.tone}`}>{badge.text}</span> : null}
                </button>
              );
            })}
          </nav>
          <div className="spine-foot">
            {vault ? (
              <button type="button" className="spine-vault" onClick={() => setScreen('vault')}>
                <span className="spine-caption">{vault.workspace ? 'Cópia do GitHub' : 'Pasta local'}</span>
                <span className="spine-vault-name">{vault.label}</span>
                <span className="spine-vault-meta">
                  {vault.concepts.length} conceitos · {vault.counts.errors} erros · {vault.counts.warnings} avisos
                </span>
              </button>
            ) : (
              <div className="spine-vault is-empty">
                <span className="spine-caption">Nenhum vault aberto</span>
              </div>
            )}
            <div className="spine-version">
              {api.demo ? <span className="demo-flag">Demonstração</span> : null}
              OKFBro {info?.version ?? ''}
            </div>
          </div>
        </aside>

        <main className="stage">
          {booted ? (
            <>
              <VaultScreen active={screen === 'vault'} />
              <ImportScreen active={screen === 'import'} />
              <GitHubScreen active={screen === 'github'} />
              <SettingsScreen active={screen === 'settings'} info={info} />
            </>
          ) : (
            <div className="booting">
              <span className="spinner" /> Abrindo…
            </div>
          )}
        </main>

        {progress ? (
          <div className="progress" role="status">
            <span className="progress-scope">{SCOPE_LABEL[progress.scope]}</span>
            <span className="progress-message">{progress.message}</span>
            <span className={`progress-track${progress.total > 0 ? '' : ' is-indeterminate'}`}>
              <span style={{ width: progress.total > 0 ? `${(progress.done / progress.total) * 100}%` : undefined }} />
            </span>
          </div>
        ) : null}

        <div className="notices" aria-live="polite">
          {notices.map((notice) => (
            <div key={notice.id} className={`notice tone-${notice.tone}`}>
              <Icon name={notice.tone === 'error' ? 'alert' : notice.tone === 'ok' ? 'check' : 'info'} />
              <span>{notice.text}</span>
              <button type="button" className="notice-close" aria-label="Fechar" onClick={() => setNotices((list) => list.filter((item) => item.id !== notice.id))}>
                <Icon name="close" size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </AppContext.Provider>
  );
}
