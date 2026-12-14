import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiContext, loadApi, messageOf } from './api';
import { App } from './App';
import './styles.css';

const root = createRoot(document.getElementById('root') as HTMLElement);

async function start(): Promise<void> {
  try {
    const api = await loadApi();
    const [settings, info] = await Promise.all([api.getSettings(), api.appInfo().catch(() => null)]);
    root.render(
      <StrictMode>
        <ApiContext.Provider value={api}>
          <App initialSettings={settings} info={info} />
        </ApiContext.Provider>
      </StrictMode>,
    );
  } catch (error) {
    root.render(
      <div className="fatal">
        <h1>O OKFBro não conseguiu abrir</h1>
        <p>{messageOf(error)}</p>
      </div>,
    );
  }
}

void start();
