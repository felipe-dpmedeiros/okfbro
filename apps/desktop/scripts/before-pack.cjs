// Hook beforePack do electron-builder: recusa empacotar sem o Python embutido
// ou com o Python de outra plataforma (por exemplo, o do Mac num instalador do
// Windows). O scripts/prepare-python.py grava a plataforma em okfbro-runtime.json.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Arch } = require('electron-builder');

const PLATFORMS = { win32: 'win', darwin: 'mac', linux: 'linux' };

exports.default = async function beforePack(context) {
  const manifestPath = join(__dirname, '..', 'resources', 'python', 'okfbro-runtime.json');
  const expected = `${PLATFORMS[context.electronPlatformName] ?? context.electronPlatformName}-${Arch[context.arch]}`;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    throw new Error(
      `Falta o Python embutido em resources/python. Monte com: python3.12 scripts/prepare-python.py --target ${expected} ` +
        '(ou use "npm run dist:win" / "npm run dist:mac", que fazem tudo).',
    );
  }
  if (manifest.target !== expected) {
    throw new Error(
      `resources/python é para ${manifest.target}, mas este pacote é para ${expected}. ` +
        `Monte de novo com: python3.12 scripts/prepare-python.py --target ${expected}`,
    );
  }
};
