import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';
import type { DocumentInfo, GitHubStatus, Settings, VaultSummary } from '../../shared/api';

export type Screen = 'vault' | 'import' | 'github' | 'settings';

export interface QueueItem {
  path: string;
  name: string;
  info: DocumentInfo | null;
  status: 'inspecting' | 'ready' | 'converting' | 'review' | 'saved' | 'error';
  error?: string;
  savedPath?: string;
}

export interface Notice {
  id: number;
  tone: 'ok' | 'error' | 'info';
  text: string;
}

export interface AppState {
  settings: Settings;
  setSettings(settings: Settings): void;
  vault: VaultSummary | null;
  setVault(vault: VaultSummary | null): void;
  github: GitHubStatus | null;
  setGithub(status: GitHubStatus | null): void;
  queue: QueueItem[];
  setQueue: Dispatch<SetStateAction<QueueItem[]>>;
  go(screen: Screen): void;
  notify(tone: Notice['tone'], text: string): void;
  /** Roda uma ação e mostra o erro, se houver. Devolve undefined quando falha. */
  attempt<T>(action: () => Promise<T>): Promise<T | undefined>;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (!state) throw new Error('AppContext ausente');
  return state;
}
