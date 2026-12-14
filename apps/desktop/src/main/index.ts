import { app, BrowserWindow, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { lstatSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API_METHODS } from '../shared/api';
import { Controller, errorPayload } from './controller';
import { architecturePdf, writeSampleVault } from './core/samples';

const SMOKE = process.argv.includes('--smoke');
const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
/** Só em desenvolvimento: abre a janela, grava uma imagem dela e sai (para conferir a interface sem mexer no mouse). */
const CAPTURE = app.isPackaged ? undefined : option('capture');
const TEMPORARY_PREFIX = 'okfbro-smoke-';
/** Teto do teste de fumaça, abaixo dos 10 minutos que o check-packaged dá ao app. Cabe nele o carregamento do OCR (até 5 min). */
const SMOKE_LIMIT_MS = 8 * 60_000;
/** Última etapa iniciada pelo teste de fumaça: é ela que aparece se o teste travar. */
let smokeStage = 'iniciando o app';

if (SMOKE) {
  // Sem janela de erro no teste de fumaça: o Electron mostraria um diálogo modal e o
  // app ficaria parado até alguém clicar. O erro vai para o stderr e o app sai com 1.
  const fail = (error: unknown) => {
    console.error(error);
    writeSmokeReport(JSON.stringify({ erro: smokeErrorText(error) }, null, 2));
    app.exit(1);
  };
  process.on('uncaughtException', fail);
  process.on('unhandledRejection', fail);
  // O diagnóstico consulta o cofre de senhas. No Mac, cada build novo tem outra assinatura
  // ad hoc, e o Keychain pararia o teste num pedido de permissão. Aqui o cofre é simulado.
  app.commandLine.appendSwitch('use-mock-keychain');
  // Se alguma etapa travar, o app sai com 1 e diz em qual parou. Sem isso, o check-packaged
  // só veria o SIGTERM depois de 10 minutos, sem nenhuma pista.
  setTimeout(() => {
    const message = `[teste de fumaça] passou de ${SMOKE_LIMIT_MS / 60_000} min parado na etapa: ${smokeStage}`;
    writeSmokeReport(JSON.stringify({ erro: message }, null, 2));
    process.stderr.write(`${message}\n`, () => app.exit(1));
  }, SMOKE_LIMIT_MS);
}

if (SMOKE || CAPTURE) {
  // O teste de fumaça e a captura usam um perfil temporário, sem tocar nas configurações nem no token reais.
  sweepTemporaryFolders();
  app.setPath('userData', mkdtempSync(join(tmpdir(), TEMPORARY_PREFIX)));
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let window: BrowserWindow | null = null;

/** Apaga o perfil temporário no fim do teste de fumaça e da captura. */
async function removeTemporaryProfile(): Promise<void> {
  if (SMOKE || CAPTURE) await rm(app.getPath('userData'), { recursive: true, force: true }).catch(() => undefined);
}

/**
 * O Chromium regrava alguns arquivos do perfil depois que o app sai, então
 * cada execução apaga as sobras das anteriores. Só pastas com mais de dez
 * minutos, para não apagar uma execução em andamento; nunca segue links.
 */
function sweepTemporaryFolders(): void {
  const base = tmpdir();
  const limit = Date.now() - 10 * 60_000;
  let names: string[];
  try {
    names = readdirSync(base);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(TEMPORARY_PREFIX)) continue;
    const path = join(base, name);
    try {
      const stats = lstatSync(path);
      if (stats.isDirectory() && stats.mtimeMs < limit) rmSync(path, { recursive: true, force: true });
    } catch {
      // Outra execução apagou antes, ou um arquivo ainda está em uso (Windows).
    }
  }
}
const rendererUrl = process.env.ELECTRON_RENDERER_URL;

function trusted(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url ?? '';
  return rendererUrl ? url.startsWith(rendererUrl) : url.startsWith('file://');
}

function registerIpc(controller: Controller): void {
  for (const method of API_METHODS) {
    ipcMain.handle(method, async (event, ...args: unknown[]) => {
      if (!trusted(event)) return { ok: false, error: { message: 'origem não autorizada', kind: 'forbidden' } };
      try {
        const handler = controller[method] as (...params: unknown[]) => Promise<unknown>;
        return { ok: true, value: await handler.apply(controller, args) };
      } catch (error) {
        console.error(`[${method}]`, error);
        return { ok: false, error: errorPayload(error) };
      }
    });
  }
}

function createWindow(controller: Controller): void {
  window = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1024,
    minHeight: 640,
    title: 'OKFBro',
    show: false,
    backgroundColor: '#f5f6f8',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  controller.attach(window);
  // Na captura de tela a janela trabalha escondida, sem aparecer para a pessoa.
  window.once('ready-to-show', () => {
    if (!CAPTURE) window?.show();
  });
  // Links externos abrem no navegador; a janela do app nunca navega para fora.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url === window?.webContents.getURL()) return;
    event.preventDefault();
    if (url.startsWith('https://')) void shell.openExternal(url);
  });
  const hash = option('screen');
  if (rendererUrl) void window.loadURL(hash ? `${rendererUrl}#${hash}` : rendererUrl);
  else void window.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined);
  if (CAPTURE) capture(window, CAPTURE);
}

function capture(target: BrowserWindow, file: string): void {
  target.webContents.on('console-message', (event) => {
    process.stdout.write(`[renderer:${event.level}] ${event.message}\n`);
  });
  target.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      void target.webContents
        .capturePage()
        .then((image) => writeFile(file, image.toPNG()))
        .then(
          async () => {
            await removeTemporaryProfile();
            app.exit(0);
          },
          (error: unknown) => {
            console.error(error);
            app.exit(1);
          },
        );
    }, Number(option('delay') ?? 2500));
  });
}

/**
 * Teste de fumaça: converte um PDF num vault de exemplo, salva e valida.
 * Os dois são gerados na hora, então o teste roda também no app empacotado,
 * sem o repositório e sem o venv (veja `scripts/check-packaged.mjs`).
 */
async function smoke(controller: Controller): Promise<number> {
  const work = await mkdtemp(join(tmpdir(), 'okfbro-smoke-data-'));
  const vault = join(work, 'vault');
  await writeSampleVault(vault);
  const pdf = join(work, 'Arquitetura Sistema X v3 FINAL (1).pdf');
  await writeFile(pdf, architecturePdf());
  try {
    const result = await controller.smoke({
      vault,
      document: pdf,
      scanned: option('ocr-sample'),
      onStage: (name) => {
        smokeStage = name;
        console.error(`[teste de fumaça] ${name}`);
      },
    });
    const text = `${JSON.stringify(result, null, 2)}\n`;
    process.stdout.write(text);
    writeSmokeReport(text);
    const saved = result.saved as { errors: number } | undefined;
    const conversion = result.conversion as { verdict: string } | undefined;
    const worker = result.worker as { bundled: boolean } | undefined;
    // No app empacotado, o teste só passa se o worker for o Python embutido.
    const workerOk = !app.isPackaged || worker?.bundled === true;
    const scanned = result.scanned as { verdict: string; accents: boolean } | undefined;
    // Com --ocr-sample, o OCR do pacote precisa ler a página digitalizada, com acentos.
    const ocrOk = !option('ocr-sample') || (scanned?.verdict === 'conferir' && scanned.accents === true);
    return saved?.errors === 0 && conversion?.verdict === 'ok' && workerOk && ocrOk ? 0 : 1;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/**
 * O relatório do teste de fumaça também vai para o arquivo de --smoke-report, se ele foi dado.
 * O portátil abre o app de dentro e não repassa a saída dele; o arquivo é como o check-packaged
 * lê o resultado nesse caso.
 */
function writeSmokeReport(text: string): void {
  const file = option('smoke-report');
  if (!SMOKE || !file) return;
  try {
    writeFileSync(file, text.endsWith('\n') ? text : `${text}\n`);
  } catch (error) {
    console.error(`Não foi possível gravar o relatório em ${file}:`, error);
  }
}

/** O erro do teste de fumaça como texto, para o relatório. */
function smokeErrorText(error: unknown): string {
  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}

void app.whenReady().then(async () => {
  const controller = new Controller();
  await controller.init();
  app.on('before-quit', () => void controller.dispose());
  if (SMOKE) {
    let code = 1;
    try {
      code = await smoke(controller);
    } catch (error) {
      console.error(error);
      writeSmokeReport(JSON.stringify({ erro: smokeErrorText(error) }, null, 2));
    }
    await controller.dispose();
    await removeTemporaryProfile();
    app.exit(code);
    return;
  }
  registerIpc(controller);
  const vault = option('vault');
  if (vault) await controller.openVault(vault).catch((error: unknown) => console.error(error));
  createWindow(controller);
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
});

app.on('window-all-closed', () => app.quit());
