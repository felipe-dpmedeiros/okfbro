// Worker falso para testar o cliente sem Python. Fala o mesmo JSON-RPC por linhas.
import { createInterface } from 'node:readline';

const cancelled = new Set();
const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message, data) => send({ jsonrpc: '2.0', id, error: { code, message, data } });

const methods = {
  echo: (id, params) => reply(id, params ?? null),
  pid: (id) => reply(id, process.pid),
  env: (id, params) => reply(id, process.env[params?.name] ?? null),
  noise: (id) => {
    process.stdout.write('isto não é JSON\n');
    reply(id, 'ok');
  },
  chunked: (id) => {
    const text = JSON.stringify({ jsonrpc: '2.0', id, result: { texto: 'ação em partes' } });
    process.stdout.write(text.slice(0, 10));
    setTimeout(() => process.stdout.write(`${text.slice(10)}\n`), 30);
  },
  progress: (id) => {
    send({ jsonrpc: '2.0', method: 'progress', params: { id, done: 1, total: 2, message: 'página 1' } });
    send({ jsonrpc: '2.0', method: 'progress', params: { id: id + 1000, done: 9, total: 9, message: 'outro' } });
    send({ jsonrpc: '2.0', method: 'progress', params: { id, done: 2, total: 2, message: 'página 2' } });
    reply(id, 'feito');
  },
  fail: (id) => fail(id, -32000, 'arquivo não encontrado: x.pdf', { kind: 'file_not_found' }),
  // Trabalho longo que olha o cancelamento entre "páginas", como o worker real.
  slow: (id, params) => {
    const started = Date.now();
    const tick = () => {
      if (cancelled.has(id)) return fail(id, -32800, 'cancelado', { kind: 'cancelled' });
      if (Date.now() - started >= (params?.ms ?? 100)) return reply(id, 'lento');
      setTimeout(tick, 5);
    };
    tick();
  },
  // Nunca responde e ignora o cancelamento.
  hang: () => undefined,
  crash: () => {
    process.stderr.write('Traceback: falha simulada\n');
    process.exit(3);
  },
};

createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.method === '$/cancelRequest') {
    cancelled.add(message.params.id);
    return;
  }
  if (message.method === 'shutdown') {
    if (message.id !== undefined) reply(message.id, null);
    process.exit(0);
  }
  const handler = methods[message.method];
  if (!handler) return fail(message.id, -32601, `método desconhecido: ${message.method}`);
  handler(message.id, message.params);
});
