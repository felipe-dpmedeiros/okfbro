// Empacotamento do OKFBro com o electron-builder. Veja "Empacotar" no README.
//
// Piloto: instalador NSIS por usuário (sem admin), x64 e sem assinatura. A
// identidade que assina ainda não foi decidida (plano, seção 12, item 7).
// Quando for, basta configurá-la; o resto já está pronto:
//   - certificado .pfx: variáveis WIN_CSC_LINK e WIN_CSC_KEY_PASSWORD;
//   - Azure Artifact Signing: `win.azureSignOptions`.
// `win.signExts` inclui .dll e .pyd, então o python.exe, as DLLs e os módulos
// do Python embutido também saem assinados (regras de publicador do AppLocker
// e do WDAC). Sem identidade, o electron-builder pula a assinatura.

// No monorepo o Electron fica no node_modules da raiz, onde o electron-builder
// não procura; a versão exata vem do pacote instalado.
const electron = require('electron/package.json');

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'com.okfbro.desktop',
  productName: 'OKFBro',
  extraMetadata: {
    // Sem isto, a pasta de instalação herdaria o nome do pacote npm (@okfbro/desktop).
    name: 'okfbro',
    // Fabricante (CompanyName) do .exe; sem ele fica o "GitHub, Inc." do Electron.
    // Provisório: passa a ser o titular da identidade que assinar o app.
    author: { name: 'OKFBro' },
  },
  electronVersion: electron.version,
  directories: { output: 'release', buildResources: 'build' },
  // O electron-vite já junta tudo em out/; o app não tem dependências em node_modules.
  files: ['out/**/*'],
  // O Python embutido fica fora do asar, em resources/python (veja scripts/prepare-python.py).
  extraResources: [{ from: 'resources/python', to: 'python', filter: ['**/*'] }],
  asar: true,
  npmRebuild: false,
  publish: null,
  // Recusa empacotar com o Python de outra plataforma.
  beforePack: './scripts/before-pack.cjs',
  // O executável do app não serve de Node genérico (ELECTRON_RUN_AS_NODE, NODE_OPTIONS, --inspect).
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true,
    // Só vale para o .app do Mac: os fuses mudam o binário e a assinatura ad-hoc é refeita.
    resetAdHocDarwinSignature: true,
  },
  win: {
    // Instalador (nsis), versão portátil (um .exe que abre sem instalar) e zip da pasta do app.
    target: [
      { target: 'nsis', arch: ['x64'] },
      { target: 'portable', arch: ['x64'] },
      { target: 'zip', arch: ['x64'] },
    ],
    // Nome do zip. O instalador e o portátil têm nome próprio (nsis e portable abaixo).
    artifactName: '${productName}-${version}-win-${arch}.${ext}',
    signExts: ['.dll', '.pyd'],
  },
  // O portátil extrai o app para a pasta temporária a cada abertura; o zip não precisa disso.
  portable: {
    artifactName: '${productName}-${version}-portable-${arch}.${ext}',
  },
  nsis: {
    // Instala em %LOCALAPPDATA%\Programs\okfbro, sem pedir admin e sem perguntas.
    oneClick: true,
    perMachine: false,
    packElevateHelper: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'OKFBro',
    deleteAppDataOnUninstall: false,
    // Sem atualização automática no piloto, então sem o .blockmap das atualizações diferenciais.
    differentialPackage: false,
    artifactName: '${productName}-${version}-setup-${arch}.${ext}',
  },
  mac: {
    // Só para conferir o app empacotado num Mac; não é distribuído nem assinado.
    target: [{ target: 'dir' }],
    identity: null,
  },
};
