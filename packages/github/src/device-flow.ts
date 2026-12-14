/**
 * Login pelo navegador com código (OAuth device flow), o fluxo indicado pelo
 * GitHub para apps desktop: não há segredo dentro do app. Funciona com um
 * GitHub App ou um OAuth App que tenha o device flow ligado.
 */
import { GitHubError, errorFromResponse, type FetchLike } from './http.js';

export interface DeviceCode {
  deviceCode: string;
  /** O código que a pessoa digita em `verificationUri`. */
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface DeviceToken {
  accessToken: string;
  tokenType: string;
  scope: string;
  /** Tokens de GitHub App podem expirar (8 horas). */
  expiresIn?: number;
  refreshToken?: string;
}

interface FlowOptions {
  clientId: string;
  /** `https://github.com`, ou o endereço do GitHub Enterprise. */
  webUrl?: string;
  fetch?: FetchLike;
}

async function post(options: FlowOptions, path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const url = `${(options.webUrl ?? 'https://github.com').replace(/\/+$/, '')}${path}`;
  let response: Response;
  try {
    response = await doFetch(url, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'okfbro' },
      body: new URLSearchParams(params).toString(),
    });
  } catch (error) {
    throw new GitHubError(`sem conexão com ${new URL(url).host}`, 'network', undefined, error);
  }
  if (!response.ok) throw await errorFromResponse(response);
  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null) throw new GitHubError('resposta inválida do GitHub', 'invalid');
  return body as Record<string, unknown>;
}

export async function requestDeviceCode(options: FlowOptions & { scope?: string }): Promise<DeviceCode> {
  const params: Record<string, string> = { client_id: options.clientId };
  if (options.scope) params.scope = options.scope;
  const body = await post(options, '/login/device/code', params);
  if (typeof body.error === 'string') {
    const hint = body.error === 'device_flow_disabled' ? ' (ligue o device flow nas configurações do app no GitHub)' : '';
    throw new GitHubError(`o GitHub recusou o login: ${body.error}${hint}`, 'invalid', undefined, body);
  }
  return {
    deviceCode: String(body.device_code),
    userCode: String(body.user_code),
    verificationUri: String(body.verification_uri),
    expiresIn: Number(body.expires_in) || 900,
    interval: Number(body.interval) || 5,
  };
}

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

const defaultSleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new GitHubError('login cancelado', 'denied'));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new GitHubError('login cancelado', 'denied'));
      },
      { once: true },
    );
  });

/** Espera a pessoa confirmar o código no navegador e devolve o token. */
export async function pollDeviceToken(
  options: FlowOptions & { device: DeviceCode; signal?: AbortSignal; sleep?: Sleep; now?: () => number },
): Promise<DeviceToken> {
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const deadline = now() + options.device.expiresIn * 1000;
  let interval = options.device.interval;
  for (;;) {
    await sleep(interval * 1000, options.signal);
    if (now() > deadline) throw new GitHubError('o código expirou; comece o login de novo', 'expired');
    const body = await post(options, '/login/oauth/access_token', {
      client_id: options.clientId,
      device_code: options.device.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (typeof body.access_token === 'string') {
      return {
        accessToken: body.access_token,
        tokenType: String(body.token_type ?? 'bearer'),
        scope: String(body.scope ?? ''),
        expiresIn: typeof body.expires_in === 'number' ? body.expires_in : undefined,
        refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : undefined,
      };
    }
    switch (body.error) {
      case 'authorization_pending':
        continue;
      case 'slow_down':
        interval = typeof body.interval === 'number' ? body.interval : interval + 5;
        continue;
      case 'expired_token':
        throw new GitHubError('o código expirou; comece o login de novo', 'expired');
      case 'access_denied':
        throw new GitHubError('o login foi recusado no navegador', 'denied');
      default:
        throw new GitHubError(`o GitHub recusou o login: ${String(body.error)}`, 'invalid', undefined, body);
    }
  }
}
