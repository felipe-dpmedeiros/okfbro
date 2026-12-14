import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { WorkerClient, type RequestOptions, type WorkerCommand } from './client.js';
import type {
  AuditReport,
  CompareParams,
  ConversionResult,
  ConvertParams,
  PdfInspection,
  RenderedPage,
  SourceText,
  WorkerInfo,
} from './types.js';

export * from './client.js';
export type * from './types.js';

/** Worker de desenvolvimento: o venv em `python/worker/.venv` do repositório. */
export function devWorkerCommand(repoRoot: string): WorkerCommand {
  const workerDir = join(repoRoot, 'python', 'worker');
  const python =
    process.platform === 'win32'
      ? join(workerDir, '.venv', 'Scripts', 'python.exe')
      : join(workerDir, '.venv', 'bin', 'python');
  return { command: python, args: ['-m', 'okfbro_worker'], cwd: workerDir };
}

/**
 * Worker empacotado no app: Python standalone em `resources/python`, com o
 * okfbro_worker instalado no site-packages dele. `-I` ignora variáveis
 * PYTHON* e a pasta do usuário, para o Python da máquina não interferir.
 */
export function bundledWorkerCommand(resourcesPath: string): WorkerCommand {
  const base = join(resourcesPath, 'python');
  const python = process.platform === 'win32' ? join(base, 'python.exe') : join(base, 'bin', 'python3');
  return { command: python, args: ['-I', '-m', 'okfbro_worker'], cwd: base };
}

/** Escolhe o worker: `OKFBRO_PYTHON`, depois o empacotado, depois o de desenvolvimento. */
export function resolveWorkerCommand(options: { resourcesPath?: string; repoRoot?: string }): WorkerCommand | undefined {
  const override = process.env.OKFBRO_PYTHON;
  if (override && options.repoRoot) {
    return { command: override, args: ['-m', 'okfbro_worker'], cwd: join(options.repoRoot, 'python', 'worker') };
  }
  const candidates = [
    options.resourcesPath ? bundledWorkerCommand(options.resourcesPath) : undefined,
    options.repoRoot ? devWorkerCommand(options.repoRoot) : undefined,
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate.command));
}

/** Os métodos do worker do OKFBro, com tipos. */
export function workerApi(client: WorkerClient) {
  return {
    info: () => client.request<WorkerInfo>('worker.info', undefined, { timeoutMs: 30_000 }),
    inspectPdf: (path: string) => client.request<PdfInspection>('pdf.inspect', { path }, { timeoutMs: 120_000 }),
    renderPage: (path: string, page: number, scale = 1.5) =>
      client.request<RenderedPage>('pdf.render_page', { path, page, scale }, { timeoutMs: 60_000 }),
    sourceText: (path: string, kind?: 'pdf' | 'docx') =>
      client.request<SourceText>('document.text', kind ? { path, kind } : { path }, { timeoutMs: 300_000 }),
    convert: (params: ConvertParams, options?: RequestOptions) =>
      client.request<ConversionResult>('document.convert', { ...params }, options),
    compare: (params: CompareParams, options?: RequestOptions) =>
      client.request<AuditReport>('audit.compare', { ...params }, options),
  };
}

export type WorkerApi = ReturnType<typeof workerApi>;
