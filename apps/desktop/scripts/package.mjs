#!/usr/bin/env node
// Empacota o OKFBro num comando só:
//   1. monta o Python embutido em resources/python (scripts/prepare-python.py);
//   2. compila o app (electron-vite build);
//   3. roda o electron-builder: instalador NSIS, versão portátil e zip (x64) para o Windows, ou a pasta do app no Mac;
//   4. confere o app empacotado (scripts/check-packaged.mjs), quando ele roda nesta máquina.
//
//   node scripts/package.mjs win   gera em release/: OKFBro-<versão>-setup-x64.exe, OKFBro-<versão>-portable-x64.exe e OKFBro-<versão>-win-x64.zip (no Windows ou no Mac, sem Wine)
//   node scripts/package.mjs mac   gera release/mac-arm64/OKFBro.app, só para conferir no Mac
//
// Opções: --skip-python reaproveita o resources/python já montado; --skip-check pula a conferência.
// Quem monta o Python embutido é um Python 3.12 da máquina; OKFBRO_BUILD_PYTHON aponta outro executável.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESKTOP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

const PLATFORMS = {
  win: { name: 'Windows', host: 'win32', python: 'win-x64', builder: ['--win', 'nsis', 'portable', 'zip', '--x64'] },
  mac: { name: 'macOS', host: 'darwin', python: `mac-${process.arch}`, builder: ['--mac', 'dir', `--${process.arch}`] },
};

function step(text) {
  console.log(`\n== ${text}`);
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: DESKTOP });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(`\nFalhou: ${[command, ...args].join(' ')} (código ${result.status ?? result.signal})`);
    process.exit(result.status || 1);
  }
}

/** Um Python 3.12 da máquina: OKFBRO_BUILD_PYTHON, o lançador `py` do Windows ou o do PATH. */
function buildPython() {
  const candidates = [];
  if (process.env.OKFBRO_BUILD_PYTHON) candidates.push([process.env.OKFBRO_BUILD_PYTHON]);
  if (process.platform === 'win32') candidates.push(['py', '-3.12']);
  candidates.push(['python3.12'], ['python3'], ['python']);
  for (const [command, ...prefix] of candidates) {
    const probe = spawnSync(command, [...prefix, '-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], {
      encoding: 'utf8',
    });
    if (probe.status === 0 && probe.stdout.trim() === '3.12') return [command, ...prefix];
  }
  console.error('Não achei um Python 3.12 nesta máquina. Instale o 3.12 ou aponte OKFBRO_BUILD_PYTHON para ele.');
  process.exit(1);
}

function cli(pkg, file) {
  return join(dirname(require.resolve(`${pkg}/package.json`)), file);
}

function main() {
  const [key, ...flags] = process.argv.slice(2);
  const platform = PLATFORMS[key];
  if (!platform) {
    console.error('Uso: node scripts/package.mjs win|mac [--skip-python] [--skip-check]');
    process.exit(2);
  }

  if (flags.includes('--skip-python')) {
    console.log('Reaproveitando o resources/python já montado (o electron-builder confere a plataforma).');
  } else {
    step(`Python embutido para ${platform.python}`);
    const [python, ...prefix] = buildPython();
    run(python, [...prefix, '-I', join(DESKTOP, 'scripts', 'prepare-python.py'), '--target', platform.python]);
  }

  step('Compilando o app (electron-vite build)');
  run(process.execPath, [cli('electron-vite', 'bin/electron-vite.js'), 'build']);

  step(`Empacotando para ${platform.name} (electron-builder ${platform.builder.join(' ')})`);
  run(process.execPath, [cli('electron-builder', 'cli.js'), ...platform.builder, '--publish', 'never']);

  if (key === 'win') {
    // O que está em release/: instalador, portátil e zip.
    const release = join(DESKTOP, 'release');
    for (const file of readdirSync(release).filter((name) => /\.(exe|zip)$/.test(name))) {
      console.log(`Arquivo: ${join(release, file)}`);
    }
  }

  if (flags.includes('--skip-check')) return;
  if (process.platform !== platform.host) {
    console.log(`\nO app para ${platform.name} não roda nesta máquina: confira num ${platform.name} com "npm run check:packaged".`);
    return;
  }
  step('Conferindo o app empacotado');
  run(process.execPath, [join(DESKTOP, 'scripts', 'check-packaged.mjs')]);
}

main();
