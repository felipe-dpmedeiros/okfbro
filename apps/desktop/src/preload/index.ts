import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import { API_METHODS, PROGRESS_CHANNEL, type ProgressEvent } from '../shared/api';

const allowed = new Set<string>(API_METHODS);

/** A ponte expõe só os métodos da API; a interface monta a API tipada em cima dela. */
contextBridge.exposeInMainWorld('okfbroBridge', {
  call(method: string, args: unknown[]): Promise<unknown> {
    if (!allowed.has(method)) return Promise.reject(new Error(`método desconhecido: ${method}`));
    return ipcRenderer.invoke(method, ...args);
  },
  onProgress(listener: (event: ProgressEvent) => void): () => void {
    const handler = (_event: IpcRendererEvent, progress: ProgressEvent) => listener(progress);
    ipcRenderer.on(PROGRESS_CHANNEL, handler);
    return () => ipcRenderer.removeListener(PROGRESS_CHANNEL, handler);
  },
  /** Caminho de um arquivo arrastado para a janela (o Chromium não expõe mais `File.path`). */
  pathForFile(file: File): string {
    return webUtils.getPathForFile(file);
  },
});
