import { createContext, useContext } from 'react';
import { API_METHODS, type ApiErrorPayload, type OkfbroApi, type ProgressEvent } from '../../shared/api';

type Reply = { ok: true; value: unknown } | { ok: false; error: ApiErrorPayload };

/** O que o preload expõe em `window.okfbroBridge`. */
export interface Bridge {
  call(method: string, args: unknown[]): Promise<Reply>;
  onProgress(listener: (event: ProgressEvent) => void): () => void;
  pathForFile?(file: File): string;
}

declare global {
  interface Window {
    okfbroBridge?: Bridge;
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: string,
  ) {
    super(message);
  }
}

export interface ClientApi extends OkfbroApi {
  /** Caminho de um arquivo arrastado para a janela; null se não der para saber. */
  pathForFile(file: File): string | null;
  /** Rodando no navegador, com dados de exemplo. */
  demo: boolean;
}

function fromBridge(bridge: Bridge): ClientApi {
  const api: Record<string, unknown> = {
    demo: false,
    onProgress: (listener: (event: ProgressEvent) => void) => bridge.onProgress(listener),
    pathForFile: (file: File) => {
      try {
        return bridge.pathForFile?.(file) || null;
      } catch {
        return null;
      }
    },
  };
  for (const method of API_METHODS) {
    api[method] = async (...args: unknown[]) => {
      const reply = await bridge.call(method, args);
      if (!reply.ok) throw new ApiError(reply.error.message, reply.error.kind);
      return reply.value;
    };
  }
  return api as unknown as ClientApi;
}

export async function loadApi(): Promise<ClientApi> {
  if (window.okfbroBridge) return fromBridge(window.okfbroBridge);
  if (import.meta.env.DEV) {
    const { createDemoApi } = await import('./demo');
    return createDemoApi();
  }
  throw new Error('A ponte com o processo principal não carregou. Feche e abra o OKFBro de novo.');
}

export const ApiContext = createContext<ClientApi | null>(null);

export function useApi(): ClientApi {
  const api = useContext(ApiContext);
  if (!api) throw new Error('ApiContext ausente');
  return api;
}

export function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
