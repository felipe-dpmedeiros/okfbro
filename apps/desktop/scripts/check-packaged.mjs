#!/usr/bin/env node
// Confere o app empacotado: abre o executável com --smoke, fora do repositório e
// com PYTHONHOME e PYTHONPATH apontando para uma pasta que não existe. Passa só
// se a conversão, o salvamento e a validação derem certo com o Python embutido
// em resources/python, sem o venv de desenvolvimento.
//
//   node scripts/check-packaged.mjs                procura em release/ o app desta plataforma
//   node scripts/check-packaged.mjs <executável>   confere outro app, por exemplo o instalado
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESKTOP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Cabe o teste de fumaça (até 8 min, com o carregamento do OCR) e a folga para ele terminar.
const TIMEOUT_MS = 10 * 60_000;
// Página digitalizada (só imagem) de python/worker/tests/fixtures: o OCR do app precisa lê-la, com acentos.
const SCANNED_SAMPLE = resolve(DESKTOP, '..', '..', 'python', 'worker', 'tests', 'fixtures', 'escaneado-pt.pdf');

function defaultExecutable() {
  const release = join(DESKTOP, 'release');
  if (process.platform === 'win32') return join(release, 'win-unpacked', 'OKFBro.exe');
  if (process.platform === 'darwin') {
    const folder = process.arch === 'arm64' ? 'mac-arm64' : 'mac';
    return join(release, folder, 'OKFBro.app', 'Contents', 'MacOS', 'OKFBro');
  }
  return join(release, 'linux-unpacked', 'okfbro');
}

function run(executable, cwd, env, reportFile) {
  return new Promise((done, failed) => {
    // O relatório também vai para um arquivo: o portátil abre o app de dentro e não repassa a saída.
    const args = ['--smoke', `--ocr-sample=${SCANNED_SAMPLE}`, `--smoke-report=${reportFile}`];
    const child = spawn(executable, args, { cwd, env, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    // O primeiro SIGTERM só pede ao Electron que feche; se ele não fechar, o SIGKILL encerra.
    let force;
    const timer = setTimeout(() => {
      child.kill();
      force = setTimeout(() => child.kill('SIGKILL'), 10_000);
    }, TIMEOUT_MS);
    child.on('error', failed);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      clearTimeout(force);
      done({ code, signal, stdout, stderr });
    });
  });
}

/** O --smoke imprime um objeto JSON com recuo; o resto da saída é log. */
function report(stdout) {
  const start = stdout.indexOf('{\n');
  const end = stdout.lastIndexOf('\n}');
  if (start < 0 || end < start) return undefined;
  try {
    return JSON.parse(stdout.slice(start, end + 2));
  } catch {
    return undefined;
  }
}

/** O relatório que o app grava em --smoke-report, ou undefined se ele não chegou a gravá-lo. */
function readReport(file) {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/** As últimas `count` linhas de um texto. */
function ultimas(text, count) {
  return text.split(/\r?\n/).slice(-count).join('\n');
}

/** As linhas de etapa e de erro do app, que se perdem num log grande, seguidas do fim do log. */
function etapasEErros(text) {
  const lines = text.split(/\r?\n/);
  const cauda = lines.slice(-60);
  // Só as linhas de etapa ou erro que ficaram antes da cauda: a cauda já mostra as suas.
  const antes = lines
    .slice(0, -60)
    .filter((line) => /\[teste de fumaça\]|\[worker\]|\[ERROR|\[FATAL/.test(line))
    .slice(-300);
  return antes.length ? [...antes, '... últimas linhas do log:', ...cauda].join('\n') : cauda.join('\n');
}

async function main() {
  const executable = resolve(process.argv[2] ?? defaultExecutable());
  if (!existsSync(executable)) {
    console.error(`App empacotado não encontrado: ${executable}`);
    console.error('Empacote antes com "npm run dist:win" ou "npm run dist:mac" (veja "Empacotar" no README).');
    return 1;
  }
  if (!existsSync(SCANNED_SAMPLE)) {
    console.error(`Falta a página digitalizada de teste: ${SCANNED_SAMPLE}`);
    return 1;
  }
  console.log(`Conferindo o app empacotado: ${executable}`);

  // Fora do repositório, sem OKFBRO_PYTHON e com variáveis PYTHON* falsas: o worker
  // embutido roda com -I e precisa ignorá-las. Sem o -I, o Python nem abriria.
  const cwd = mkdtempSync(join(tmpdir(), 'okfbro-check-'));
  const bogus = join(cwd, 'nao-existe');
  const reportFile = join(cwd, 'relatorio.json');
  // ELECTRON_ENABLE_LOGGING manda o log do Chromium para o stderr; ele só aparece se a conferência falhar.
  const env = { ...process.env, PYTHONHOME: bogus, PYTHONPATH: bogus, ELECTRON_ENABLE_LOGGING: '1' };
  delete env.OKFBRO_PYTHON;
  delete env.ELECTRON_RUN_AS_NODE;

  let result;
  let written;
  try {
    result = await run(executable, cwd, env, reportFile);
    written = readReport(reportFile);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
  // O arquivo vem primeiro: o portátil não repassa a saída do app ao processo que o abriu.
  const data = written ?? report(result.stdout);
  const checks = [];
  const check = (ok, text) => checks.push({ ok: Boolean(ok), text });
  if (data?.erro) check(false, `o teste de fumaça parou: ${String(data.erro).split('\n')[0]}`);

  const worker = data?.worker ?? {};
  check(worker.bundled === true, `worker embutido: ${worker.executable ?? worker.command ?? '?'}`);
  check(String(worker.python ?? '').startsWith('3.12.'), `Python ${worker.python ?? '?'}, pypdfium2 ${worker.pypdfium2 ?? '?'}`);
  const conversion = data?.conversion ?? {};
  check(
    conversion.verdict === 'ok',
    `conversão: ${conversion.verdict ?? '?'}, cobertura ${conversion.coverage ?? '?'}, ${conversion.figures ?? '?'} figura(s)`,
  );
  const scanned = data?.scanned ?? {};
  check(
    scanned.verdict === 'conferir' && scanned.accents === true,
    `OCR embutido: ${scanned.verdict ?? '?'}, ${scanned.pages ?? '?'} página(s), confiança ${scanned.confidence ?? '?'}, acentos ${scanned.accents ?? '?'}`,
  );
  const saved = data?.saved ?? {};
  check(saved.errors === 0, `vault salvo e validado: ${saved.errors ?? '?'} erro(s), ${saved.warnings ?? '?'} aviso(s)`);
  check(result.code === 0, `o app saiu com código ${result.code ?? result.signal}`);

  for (const item of checks) console.log(`${item.ok ? '[ok]   ' : '[falha]'} ${item.text}`);
  const passed = checks.every((item) => item.ok);
  if (!passed) {
    console.error('\nSaída do app (fim):\n' + ultimas(result.stdout, 300) + '\nErros e etapas do app:\n' + etapasEErros(result.stderr));
    if (data?.erro) console.error(`Erro do app:\n${data.erro}`);
    console.error('App empacotado reprovado.');
    return 1;
  }
  console.log('App empacotado aprovado: o worker embutido converteu, auditou e salvou sem o venv.');
  return 0;
}

process.exitCode = await main();
