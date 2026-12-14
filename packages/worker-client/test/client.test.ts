import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { WorkerClient, WorkerRequestError, type WorkerClientOptions } from '../src/index.js';
import type { Progress } from '../src/types.js';

const fakeWorker = fileURLToPath(new URL('./fake-worker.mjs', import.meta.url));
const clients: WorkerClient[] = [];

function client(options: Partial<WorkerClientOptions> = {}): WorkerClient {
  const created = new WorkerClient({
    command: { command: process.execPath, args: [fakeWorker] },
    idleShutdownMs: 0,
    ...options,
  });
  clients.push(created);
  return created;
}

async function failure(promise: Promise<unknown>): Promise<WorkerRequestError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(WorkerRequestError);
    return error as WorkerRequestError;
  }
  throw new Error('o pedido deveria ter falhado');
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(async () => {
  await Promise.all(clients.splice(0).map((created) => created.dispose()));
});

describe('WorkerClient', () => {
  it('responde na ordem e junta mensagens que chegam em pedaços', async () => {
    const worker = client();
    const results = await Promise.all([
      worker.request('echo', { n: 1 }),
      worker.request('chunked'),
      worker.request('echo', { n: 3 }),
    ]);
    expect(results).toEqual([{ n: 1 }, { texto: 'ação em partes' }, { n: 3 }]);
  });

  it('entrega o progresso só do pedido que está rodando', async () => {
    const worker = client();
    const seen: Progress[] = [];
    await expect(worker.request('progress', undefined, { onProgress: (p) => seen.push(p) })).resolves.toBe('feito');
    expect(seen).toEqual([
      { done: 1, total: 2, message: 'página 1' },
      { done: 2, total: 2, message: 'página 2' },
    ]);
  });

  it('transforma o erro do worker num WorkerRequestError com o tipo', async () => {
    const worker = client();
    const error = await failure(worker.request('fail'));
    expect(error.kind).toBe('file_not_found');
    expect(error.code).toBe(-32000);
    expect(error.message).toBe('arquivo não encontrado: x.pdf');
    const unknown = await failure(worker.request('nada'));
    expect(unknown.code).toBe(-32601);
  });

  it('ignora linhas fora do protocolo e avisa no log', async () => {
    const logs: string[] = [];
    const worker = client({ onLog: (line) => logs.push(line) });
    await expect(worker.request('noise')).resolves.toBe('ok');
    expect(logs.some((line) => line.includes('fora do protocolo'))).toBe(true);
  });

  it('cancela um pedido da fila sem mexer no worker', async () => {
    const worker = client();
    const controller = new AbortController();
    const slow = worker.request('slow', { ms: 150 });
    const queued = worker.request('echo', { n: 2 }, { signal: controller.signal });
    controller.abort();
    expect((await failure(queued)).kind).toBe('cancelled');
    await expect(slow).resolves.toBe('lento');
  });

  it('cancela o pedido em andamento e o worker continua vivo', async () => {
    const worker = client();
    const pid = await worker.request<number>('pid');
    const controller = new AbortController();
    const slow = worker.request('slow', { ms: 10_000 }, { signal: controller.signal });
    await wait(50);
    controller.abort();
    expect((await failure(slow)).kind).toBe('cancelled');
    await expect(worker.request('pid')).resolves.toBe(pid);
  });

  it('mata o worker que ignora o cancelamento e segue a fila num processo novo', async () => {
    const worker = client({ cancelGraceMs: 100 });
    const pid = await worker.request<number>('pid');
    const controller = new AbortController();
    const hang = worker.request('hang', undefined, { signal: controller.signal });
    const next = worker.request<number>('pid');
    await wait(30);
    controller.abort();
    expect((await failure(hang)).kind).toBe('cancelled');
    const newPid = await next;
    expect(newPid).not.toBe(pid);
  });

  it('desiste por tempo e reinicia', async () => {
    const worker = client({ cancelGraceMs: 50 });
    const pid = await worker.request<number>('pid');
    const error = await failure(worker.request('hang', undefined, { timeoutMs: 100 }));
    expect(error.kind).toBe('timeout');
    await expect(worker.request<number>('pid')).resolves.not.toBe(pid);
  });

  it('recusa o pedido quando o worker cai e abre outro para o próximo', async () => {
    const worker = client();
    const pid = await worker.request<number>('pid');
    const crash = worker.request('crash');
    const next = worker.request<number>('pid');
    const error = await failure(crash);
    expect(error.kind).toBe('worker_exited');
    expect((error.data as { stderr: string }).stderr).toContain('falha simulada');
    await expect(next).resolves.not.toBe(pid);
  });

  it('desiste da fila depois de quedas seguidas', async () => {
    const worker = client({ maxConsecutiveFailures: 2 });
    const first = worker.request('crash');
    const second = worker.request('crash');
    const third = worker.request('echo', { n: 3 });
    expect((await failure(first)).kind).toBe('worker_exited');
    expect((await failure(second)).kind).toBe('worker_exited');
    expect((await failure(third)).kind).toBe('worker_unavailable');
    await expect(worker.request('echo', { n: 4 })).resolves.toEqual({ n: 4 });
  });

  it('avisa quando o executável não existe', async () => {
    const worker = client({ command: { command: '/caminho/que/nao/existe/python', args: [] } });
    const [first, second] = await Promise.all([failure(worker.request('echo')), failure(worker.request('echo'))]);
    expect(first.kind).toBe('worker_unavailable');
    expect(second.kind).toBe('worker_unavailable');
  });

  it('desliga quando ocioso e liga de novo quando precisa', async () => {
    const worker = client({ idleShutdownMs: 50 });
    const pid = await worker.request<number>('pid');
    expect(worker.running).toBe(true);
    await wait(250);
    expect(worker.running).toBe(false);
    await expect(worker.request<number>('pid')).resolves.not.toBe(pid);
  });

  it('dispose recusa o que está rodando e o que está na fila', async () => {
    const worker = client();
    const hang = failure(worker.request('hang'));
    const queued = failure(worker.request('echo'));
    await wait(30);
    await worker.dispose();
    expect((await hang).kind).toBe('closed');
    expect((await queued).kind).toBe('closed');
    expect((await failure(worker.request('echo'))).kind).toBe('closed');
    expect(worker.running).toBe(false);
  });

  it('põe uma thread no BLAS e no OpenMP do worker, e o comando pode trocar isso', async () => {
    const worker = client();
    await expect(worker.request<string | null>('env', { name: 'OPENBLAS_NUM_THREADS' })).resolves.toBe(
      process.env.OPENBLAS_NUM_THREADS ?? '1',
    );
    await expect(worker.request<string | null>('env', { name: 'OMP_NUM_THREADS' })).resolves.toBe(
      process.env.OMP_NUM_THREADS ?? '1',
    );
    const custom = client({ command: { command: process.execPath, args: [fakeWorker], env: { OPENBLAS_NUM_THREADS: '4' } } });
    await expect(custom.request<string | null>('env', { name: 'OPENBLAS_NUM_THREADS' })).resolves.toBe('4');
  });
});
