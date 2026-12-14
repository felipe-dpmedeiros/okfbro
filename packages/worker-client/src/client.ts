import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Progress } from './types.js';

/** Como abrir o worker: executável, argumentos, pasta e variáveis extras. */
export interface WorkerCommand {
  command: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string | undefined>;
}

export interface WorkerClientOptions {
  command: WorkerCommand;
  /** Tempo máximo de um pedido depois de enviado ao worker. Padrão: 10 minutos. */
  requestTimeoutMs?: number;
  /** Quanto esperar o worker parar sozinho depois de um cancelamento antes de matá-lo. Padrão: 3 s. */
  cancelGraceMs?: number;
  /** Desliga o worker depois desse tempo sem trabalho; 0 deixa ligado. Padrão: 2 minutos. */
  idleShutdownMs?: number;
  /** Quantas quedas seguidas, sem nenhuma resposta, antes de desistir da fila. Padrão: 3. */
  maxConsecutiveFailures?: number;
  /** Recebe o stderr do worker e avisos do cliente, linha a linha. */
  onLog?: (line: string) => void;
}

export interface RequestOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (progress: Progress) => void;
}

/**
 * Falha de um pedido. `kind` diz o que houve: o tipo de erro do worker
 * (`file_not_found`, `encrypted`...) ou um destes, do cliente:
 * `timeout`, `cancelled`, `worker_exited`, `worker_unavailable`, `closed`.
 */
export class WorkerRequestError extends Error {
  override readonly name = 'WorkerRequestError';

  constructor(
    message: string,
    readonly kind: string,
    readonly code: number,
    readonly data?: unknown,
  ) {
    super(message);
  }
}

const CLIENT_ERROR = -32001;
const CANCELLED = -32800;

interface Job {
  id: number;
  method: string;
  params: Record<string, unknown> | undefined;
  options: RequestOptions;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  settled: boolean;
  timer?: ReturnType<typeof setTimeout>;
  onAbort?: () => void;
}

type Child = ChildProcessWithoutNullStreams;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clientError(message: string, kind: string, data?: unknown): WorkerRequestError {
  return new WorkerRequestError(message, kind, kind === 'cancelled' ? CANCELLED : CLIENT_ERROR, data);
}

/**
 * Cliente JSON-RPC 2.0 do worker, uma mensagem por linha no stdin e no stdout.
 *
 * O worker trata um pedido por vez, então a fila fica aqui: só um pedido vai
 * para o processo de cada vez. Isso deixa cancelar, reiniciar e desligar por
 * ociosidade sem perder os pedidos que estão esperando.
 */
export class WorkerClient {
  readonly #command: WorkerCommand;
  readonly #requestTimeoutMs: number;
  readonly #cancelGraceMs: number;
  readonly #idleShutdownMs: number;
  readonly #maxFailures: number;
  readonly #onLog: ((line: string) => void) | undefined;

  #child: Child | undefined;
  #queue: Job[] = [];
  #current: Job | undefined;
  #nextId = 1;
  #failures = 0;
  #closed = false;
  #idleTimer: ReturnType<typeof setTimeout> | undefined;
  #graceTimer: ReturnType<typeof setTimeout> | undefined;
  #stderrTail: string[] = [];

  constructor(options: WorkerClientOptions) {
    this.#command = options.command;
    this.#requestTimeoutMs = options.requestTimeoutMs ?? 10 * 60_000;
    this.#cancelGraceMs = options.cancelGraceMs ?? 3_000;
    this.#idleShutdownMs = options.idleShutdownMs ?? 2 * 60_000;
    this.#maxFailures = options.maxConsecutiveFailures ?? 3;
    this.#onLog = options.onLog;
  }

  /** O processo do worker está aberto. */
  get running(): boolean {
    return this.#child !== undefined;
  }

  get pid(): number | undefined {
    return this.#child?.pid;
  }

  /** Pedidos esperando, sem contar o que está rodando. */
  get queued(): number {
    return this.#queue.length;
  }

  get busy(): boolean {
    return this.#current !== undefined;
  }

  request<T>(method: string, params?: Record<string, unknown>, options: RequestOptions = {}): Promise<T> {
    if (this.#closed) return Promise.reject(clientError('o worker foi encerrado', 'closed'));
    if (options.signal?.aborted) return Promise.reject(clientError('pedido cancelado', 'cancelled'));
    return new Promise<T>((resolve, reject) => {
      const job: Job = {
        id: this.#nextId++,
        method,
        params,
        options,
        resolve: resolve as (value: unknown) => void,
        reject,
        settled: false,
      };
      if (options.signal) {
        job.onAbort = () => this.#abort(job);
        options.signal.addEventListener('abort', job.onAbort, { once: true });
      }
      this.#queue.push(job);
      this.#clearIdle();
      this.#pump();
    });
  }

  /** Encerra o cliente: recusa o que estiver na fila e fecha o worker. */
  async dispose(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    this.#clearIdle();
    const error = clientError('o worker foi encerrado', 'closed');
    for (const job of this.#queue.splice(0)) this.#settle(job, () => job.reject(error));
    const running = this.#current;
    this.#current = undefined;
    if (running) this.#settle(running, () => running.reject(error));
    if (this.#graceTimer) clearTimeout(this.#graceTimer);
    const child = this.#child;
    // Ocioso, o worker sai sozinho; ocupado, é morto na hora.
    if (child) await this.#shutdown(child, running ? 0 : 2_000);
  }

  #log(line: string): void {
    this.#onLog?.(line);
  }

  #settle(job: Job, action: () => void): void {
    if (job.settled) return;
    job.settled = true;
    if (job.timer) clearTimeout(job.timer);
    if (job.onAbort) job.options.signal?.removeEventListener('abort', job.onAbort);
    action();
  }

  #pump(): void {
    if (this.#current || this.#closed) return;
    if (this.#queue.length === 0) {
      this.#armIdle();
      return;
    }
    const child = this.#ensureProcess();
    const job = this.#queue.shift() as Job;
    this.#current = job;
    const message = { jsonrpc: '2.0', id: job.id, method: job.method, ...(job.params ? { params: job.params } : {}) };
    child.stdin.write(`${JSON.stringify(message)}\n`);
    this.#log(`pedido ${job.method} (${job.id}) enviado`);
    const timeout = job.options.timeoutMs ?? this.#requestTimeoutMs;
    if (timeout > 0) {
      job.timer = setTimeout(() => {
        if (this.#current !== job) return;
        this.#stopCurrent(job, clientError(`"${job.method}" passou de ${Math.round(timeout / 1000)} s`, 'timeout'));
      }, timeout);
    }
  }

  #ensureProcess(): Child {
    if (this.#child) return this.#child;
    const { command, args, cwd, env } = this.#command;
    const child = spawn(command, args, {
      cwd,
      // Pede uma thread só ao OpenBLAS, dentro do numpy, para ele não abrir o pool de threads
      // ao carregar (o carregamento do numpy travou na CI do Windows). Os padrões vêm antes do
      // ambiente do pai: uma variável definida pelo usuário ainda prevalece.
      env: {
        OPENBLAS_NUM_THREADS: '1',
        OMP_NUM_THREADS: '1',
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUNBUFFERED: '1',
        ...env,
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.#child = child;
    this.#stderrTail = [];
    // Escrever num worker que acabou de morrer dá EPIPE; quem trata a queda é o evento de saída.
    child.stdin.on('error', () => undefined);
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => this.#onLine(child, line));
    createInterface({ input: child.stderr, crlfDelay: Infinity }).on('line', (line) => {
      if (child === this.#child) {
        this.#stderrTail.push(line);
        if (this.#stderrTail.length > 40) this.#stderrTail.shift();
      }
      this.#log(line);
    });
    child.on('error', (error) => this.#onExit(child, error));
    child.on('exit', (code, signal) => this.#onExit(child, undefined, code, signal));
    return child;
  }

  #onLine(child: Child, line: string): void {
    if (child !== this.#child || !line.trim()) return;
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      this.#log(`[worker] linha fora do protocolo: ${line.slice(0, 200)}`);
      return;
    }
    if (!isRecord(message)) return;
    const job = this.#current;
    if (message.method === 'progress' && isRecord(message.params)) {
      const params = message.params;
      if (job && params.id === job.id && !job.settled) {
        job.options.onProgress?.({
          done: Number(params.done) || 0,
          total: Number(params.total) || 0,
          message: typeof params.message === 'string' ? params.message : '',
        });
      }
      return;
    }
    if (!('id' in message) || !('result' in message || 'error' in message)) return;
    if (!job || message.id !== job.id) {
      this.#log(`[worker] resposta sem pedido: ${line.slice(0, 200)}`);
      return;
    }
    this.#current = undefined;
    this.#log(`pedido ${job.method} (${job.id}) respondeu`);
    this.#failures = 0;
    if (this.#graceTimer) clearTimeout(this.#graceTimer);
    if (isRecord(message.error)) {
      const { code, data } = message.error;
      const text = typeof message.error.message === 'string' ? message.error.message : 'erro do worker';
      const kind = isRecord(data) && typeof data.kind === 'string' ? data.kind : 'worker_error';
      const error = new WorkerRequestError(text, kind, typeof code === 'number' ? code : CLIENT_ERROR, data);
      this.#settle(job, () => job.reject(error));
    } else {
      this.#settle(job, () => job.resolve(message.result));
    }
    this.#pump();
  }

  #onExit(child: Child, error?: Error, code?: number | null, signal?: NodeJS.Signals | null): void {
    if (child !== this.#child) return;
    this.#child = undefined;
    this.#clearIdle();
    if (this.#graceTimer) clearTimeout(this.#graceTimer);
    const job = this.#current;
    this.#current = undefined;
    const stderr = this.#stderrTail.slice(-10).join('\n');
    this.#failures += 1;
    const missing = (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
    if (job) {
      const failure = error
        ? clientError(`não foi possível abrir o worker: ${error.message}`, 'worker_unavailable', { stderr })
        : clientError(`o worker parou durante "${job.method}" (${signal ?? `código ${code}`})`, 'worker_exited', { code, signal, stderr });
      this.#settle(job, () => job.reject(failure));
    }
    if (missing || this.#failures >= this.#maxFailures) {
      const failure = clientError(
        missing ? `o executável do worker não existe: ${this.#command.command}` : 'o worker caiu várias vezes seguidas',
        'worker_unavailable',
        { stderr },
      );
      for (const queued of this.#queue.splice(0)) this.#settle(queued, () => queued.reject(failure));
      this.#failures = 0;
      return;
    }
    this.#pump();
  }

  #abort(job: Job): void {
    const index = this.#queue.indexOf(job);
    if (index >= 0) {
      this.#queue.splice(index, 1);
      this.#settle(job, () => job.reject(clientError('pedido cancelado', 'cancelled')));
      return;
    }
    if (this.#current === job) this.#stopCurrent(job, clientError('pedido cancelado', 'cancelled'));
  }

  /**
   * Para o pedido que está rodando: avisa o worker, que para entre páginas e
   * continua vivo. Se ele não responder a tempo, o processo é morto e a fila
   * segue num processo novo.
   */
  #stopCurrent(job: Job, error: WorkerRequestError): void {
    this.#settle(job, () => job.reject(error));
    const child = this.#child;
    if (!child) return;
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: '$/cancelRequest', params: { id: job.id } })}\n`);
    if (this.#graceTimer) clearTimeout(this.#graceTimer);
    this.#graceTimer = setTimeout(() => {
      if (this.#current !== job || this.#child !== child) return;
      this.#log(`[worker] "${job.method}" não parou depois do cancelamento; reiniciando o worker`);
      this.#child = undefined;
      this.#current = undefined;
      child.kill();
      this.#pump();
    }, this.#cancelGraceMs);
  }

  #armIdle(): void {
    this.#clearIdle();
    if (this.#idleShutdownMs <= 0 || !this.#child) return;
    const child = this.#child;
    this.#idleTimer = setTimeout(() => {
      if (this.#current || this.#queue.length > 0 || this.#child !== child) return;
      void this.#shutdown(child, 2_000);
    }, this.#idleShutdownMs);
    this.#idleTimer.unref?.();
  }

  #clearIdle(): void {
    if (this.#idleTimer) clearTimeout(this.#idleTimer);
    this.#idleTimer = undefined;
  }

  /** Pede para o worker sair; mata se não sair a tempo. O cliente já esquece o processo. */
  #shutdown(child: Child, graceMs: number): Promise<void> {
    if (this.#child === child) this.#child = undefined;
    return new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) {
        resolve();
        return;
      }
      const killer = setTimeout(() => child.kill(), graceMs);
      killer.unref?.();
      child.once('exit', () => {
        clearTimeout(killer);
        resolve();
      });
      if (graceMs > 0) {
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'shutdown' })}\n`);
        child.stdin.end();
      } else {
        child.kill();
      }
    });
  }
}
