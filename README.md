# OKFBro

App desktop que converte PDF e Word em conceitos [OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format), confere a conversão com o original e publica no GitHub como proposta (branch e pull request em rascunho), sem precisar de Git instalado.

> **Estado:** protótipo das Fases 1 a 3 do [plano](plans/plano-okfbro.md), em 14/12/2026. Roda em modo de desenvolvimento e já gera um instalador piloto para Windows, com o Python embutido e o OCR, sem assinatura e ainda não testado num Windows (veja [Empacotar](#empacotar)).

## O que já funciona

- **Vault**
  - Abrir uma pasta local ou baixar o vault do GitHub.
  - Tabela de conceitos com tipo, situação, nível de confiança e data do documento.
  - Validação OKF v0.3, com os mesmos códigos E/W/I do `validate.py` oficial, mais as regras X301 a X309 do OKFBro.
  - `index.md` e `log.md` gerados pelo app.
- **Importar**
  - Arraste ou escolha vários PDFs e arquivos `.docx`.
  - O app avisa sobre duplicatas (mesmo SHA-256). Páginas escaneadas são lidas por OCR, offline, com os modelos dentro do app.
  - A conversão é feita um documento por vez.
- **Revisão lado a lado**
  - A página do original fica ao lado do Markdown, que tem uma frase por linha.
  - A conferência mostra quanto do texto do original está no Markdown, os trechos que faltam, o texto sem origem e os números que faltam ou que não existem no original.
  - O resultado sai como carimbo: CONFERE, CONFERIR ou REVISAR. CONFERIR quer dizer que alguma página foi lida por OCR: a conferência mostra quais, e a pessoa compara o texto com a página do original ao lado. REVISAR aparece quando uma página digitalizada ficou sem leitura, quando o texto não bate com o original ou quando não há texto para comparar.
  - O cursor no Markdown leva à página de origem.
- **Salvar**
  - Grava o conceito como rascunho (`status: draft`), com a proveniência no frontmatter: em `sources`, o caminho do original, a data do documento (`last_modified`), o SHA-256, as páginas e o conversor (`x-okfbro-*`).
  - Grava as figuras em `assets/<conceito>/`, na pasta do conceito, e o original em `references/originais/`.
  - Guarda a conversão intocada, o mapa de origem e o histórico da fonte em `.okfbro/`.
  - Registra a mudança no log.
- **GitHub**
  - Login pelo navegador (device flow de um GitHub App) ou por token.
  - Cópia de trabalho baixada pela API, pela rede do Chromium, que já usa o proxy do sistema.
  - "Trazer novidades" faz merge arquivo a arquivo, e você escolhe a versão quando há conflito.
  - Publicar cria a branch `proposals/<login>/<data>-<assunto>`, um commit único (`createCommitOnBranch`) e um PR em rascunho com relatório de fontes e validação.
  - Os envios seguintes entram na mesma proposta.
  - A lista de branches indica as que já foram incorporadas e podem ser apagadas.
- **Ajustes e diagnóstico**
  - Ajustes: host do GitHub, Client ID, pasta dos originais, tipo padrão e quem revisa.
  - Diagnóstico do worker Python, do proxy, da API do GitHub e do cofre de senhas, com relatório para copiar.
- **CLI `okfbro`:** `validate`, `index`, `log`, `list` e `rules`, com o mesmo núcleo do app.

## Estrutura

| Pasta | O que é |
|---|---|
| `packages/okf-core` | Leitura, validação, índice, log, nível de confiança e gravação de conceitos OKF |
| `packages/okf-cli` | Linha de comando `okfbro` |
| `packages/worker-client` | Cliente do worker Python: fila, progresso, cancelamento e reinício |
| `packages/github` | GitHub sem Git: device flow, branches, commit único, PR e download do repositório |
| `apps/desktop` | App Electron: processo principal, preload e interface React |
| `apps/desktop/build` | Ícone do app: o desenho em SVG e os arquivos que o instalador usa |
| `python/worker` | Worker Python: conversão de PDF (pypdfium2) e Word, auditoria, JSON-RPC por stdio |
| `scripts/parity` | Compara o validador com o `validate.py` oficial |
| `plans/`, `reports/`, `research_notes/` | Plano do produto e a pesquisa que o embasou |

## Preparar o ambiente

Você precisa de Node 24 com npm 11 e de Python 3.12.

Instale as dependências JavaScript:

```bash
npm install
```

O Electron 45 baixa o binário dele só no primeiro uso. Para não esperar nessa hora, baixe antes:

```bash
node node_modules/electron/install.js
```

Crie o ambiente do worker Python e instale as dependências travadas por hash, as mesmas do app empacotado (pypdfium2 e o OCR):

```bash
python3.12 -m venv python/worker/.venv
```

```bash
python/worker/.venv/bin/pip install --require-hashes -r apps/desktop/scripts/requirements-runtime.txt
```

No Windows, crie o ambiente com `py -3.12 -m venv python\worker\.venv` e troque `.venv/bin` por `.venv\Scripts` nos comandos.

## Rodar

App completo, com recarga automática:

```bash
npm run dev -w @okfbro/desktop
```

Só a interface, num navegador comum, com dados de demonstração. Não precisa de Electron nem de Python. Abre em `http://localhost:5199`.

```bash
npm run dev:ui -w @okfbro/desktop
```

Teste de fumaça. Ele compila o app e abre o Electron sem janela, com um perfil temporário. Depois gera um PDF e um vault de exemplo, converte o PDF, salva o resultado e valida. É o mesmo teste que confere o app empacotado.

```bash
npm run smoke -w @okfbro/desktop
```

Linha de comando, sobre qualquer vault:

```bash
npm run okfbro -- validate caminho/do/vault
```

## Testes

```bash
npm test
```

```bash
npm run typecheck
```

```bash
cd python/worker && .venv/bin/python -m unittest discover -s tests
```

## Empacotar

O instalador piloto é um NSIS para Windows x64, sem assinatura. Ele instala por usuário em `%LOCALAPPDATA%\Programs\okfbro`, sem pedir admin e sem perguntas, e cria atalhos no menu Iniciar e na área de trabalho. Leva dentro o Python 3.12 ([python-build-standalone](https://github.com/astral-sh/python-build-standalone)), o pypdfium2, o OCR e o worker, com o bytecode já compilado. Nada é baixado na máquina do usuário.

O OCR usa o RapidOCR (Apache-2.0), com os modelos PP-OCRv6 para português dentro do pacote, e o onnxruntime para rodar os modelos. Ele é o maior custo do app: no Mac, o Python embutido ocupa 383 MB e o app inteiro, 644 MB. O instalador do Windows fica em 208 MB, contra 122 MB antes do OCR.

O ícone fica em [`apps/desktop/build`](apps/desktop/build). `icon.svg` é o desenho editável: uma folha de papel que vira Markdown (o `#`) e sai com um selo de conferido. `icon-small.svg` é a versão para 16 a 48 px, sem texto nem selo. `icon.ico` (Windows), `icon.icns` (Mac) e `icon.png` são os arquivos que o electron-builder usa. Eles saem do SVG por um passo manual, sem comando no projeto: se o desenho mudar, gere os três de novo.

Você precisa do ambiente de [Preparar o ambiente](#preparar-o-ambiente), menos o venv: basta um Python 3.12 na máquina de build (`python3.12`, ou `py -3.12` no Windows). Para gerar o instalador:

```bash
npm run dist:win -w @okfbro/desktop
```

O comando faz quatro passos:

1. Monta `apps/desktop/resources/python` com [`scripts/prepare-python.py`](apps/desktop/scripts/prepare-python.py). Baixa o Python travado em `python-runtime.json` e confere o SHA-256 dele contra o `SHA256SUMS` da release. Instala as wheels travadas por hash em `requirements-runtime.txt`, copia o worker e pré-compila o bytecode. Os downloads ficam em `apps/desktop/.cache/`.
2. Compila o app com o electron-vite.
3. Empacota com o electron-builder ([`electron-builder.cjs`](apps/desktop/electron-builder.cjs)). O Python vai fora do asar, em `resources/python`, e o `before-pack.cjs` recusa um Python montado para outra plataforma.
4. Confere o app empacotado, se a plataforma for a da máquina: [`scripts/check-packaged.mjs`](apps/desktop/scripts/check-packaged.mjs) roda o teste de fumaça no app, sem o venv e com `PYTHONHOME` e `PYTHONPATH` falsos. Só aprova se o worker for o Python embutido e se o OCR ler uma página digitalizada de teste, com acentos.

Saem três arquivos em `apps/desktop/release/`: o instalador, `OKFBro-<versão>-setup-x64.exe`; a versão portátil, `OKFBro-<versão>-portable-x64.exe`, que é um `.exe` só e abre sem instalar; e o zip, `OKFBro-<versão>-win-x64.zip`, com a pasta do app (abre-se o `OKFBro.exe` de dentro). A portátil extrai o app inteiro para a pasta temporária do Windows a cada abertura, então demora mais para abrir; o zip não faz isso. Dá para gerar tudo num Mac, sem Wine, mas o app para Windows só roda num Windows. Num Mac, o empacotamento pode ser conferido com o Python do próprio Mac. O resultado, `apps/desktop/release/mac-arm64/OKFBro.app`, serve só para essa conferência:

```bash
npm run dist:mac -w @okfbro/desktop
```

Para conferir um app já instalado, passe o executável. No PowerShell:

```powershell
npm run check:packaged -w @okfbro/desktop -- "$env:LOCALAPPDATA\Programs\okfbro\OKFBro.exe"
```

No GitHub Actions, o workflow [`instalador-windows.yml`](.github/workflows/instalador-windows.yml) gera os três arquivos num `windows-latest`. Depois instala o `.exe` em modo silencioso, confere o app instalado e o portátil, e guarda como artefatos, por 30 dias, o instalador, o SBOM e o SHA-256 dos três arquivos. Ele roda em cada pull request, toda segunda-feira, à mão (Run workflow) e numa tag `v*`. A seção [Esteira no GitHub Actions](#esteira-no-github-actions) explica o resto.

No teste de campo, observe:

- **SmartScreen.** O piloto não é assinado, então o Windows avisa que o app não é reconhecido. Para seguir, clique em "Mais informações" e depois em "Executar assim mesmo". Se a política da empresa não deixar, isso já responde à pergunta da Fase 0.
- **AppLocker e WDAC.** Eles podem bloquear o `OKFBro.exe` ou o `resources\python\python.exe` no perfil do usuário. A tela de Ajustes e diagnóstico mostra se o worker abriu e de qual `python.exe`.
- **Proxy.** O app usa a rede do Electron, que segue o proxy do sistema. Confira o GitHub pela tela de diagnóstico.
- **Desinstalar.** Pelos Aplicativos instalados do Windows. As configurações e o token ficam em `%APPDATA%\OKFBro`.

A assinatura fica para quando a identidade estiver decidida (seção 12 do plano), mas a configuração já está pronta. Com `WIN_CSC_LINK` e `WIN_CSC_KEY_PASSWORD` (certificado OV ou da CA interna) ou com `win.azureSignOptions` (Azure Artifact Signing), o electron-builder assina o `OKFBro.exe`, o instalador e os `.exe`, `.dll` e `.pyd` do Python embutido. Não mude o `appId` (`com.okfbro.desktop`): é ele que identifica a instalação nas atualizações.

## Problemas conhecidos

- **"Cannot find native binding" ao rodar os testes.** É um bug do npm com dependências opcionais ([npm/cli#4828](https://github.com/npm/cli/issues/4828)). Depois de um `npm install` incremental, o binário do rolldown some. Para resolver, apague e instale tudo de novo, e depois baixe o Electron outra vez:

  ```bash
  rm -rf node_modules package-lock.json && npm install
  ```

  ```bash
  node node_modules/electron/install.js
  ```

- **OCR com limites.** O OCR lê páginas sem texto, mas não vê negrito nem recuo: um parágrafo recuado pode sair junto com o item anterior, e os títulos são reconhecidos só pelo tamanho da letra. Tabelas de páginas digitalizadas saem como linhas de texto, então confira com a página. A precisão foi medida só em páginas geradas pelo teste, limpas e degradadas (rotação, borrão, ruído, JPEG); ainda não foi medida em digitalizações reais da equipe. O Docling, que faria o layout completo, continua fora do app porque pesa de 1,5 a 2 GB.
- **Licenças para revisão.** Os modelos do RapidOCR são Apache-2.0, como diz o aviso `MODEL_LICENSES.md` do próprio pacote. O OpenCV redistribui o FFmpeg sob LGPL 2.1 (aviso em `cv2/LICENSE-3RD-PARTY.txt`, dentro do Python embutido). O jurídico precisa revisar isso antes de distribuir o instalador.
- **Login pelo navegador.** Precisa do Client ID de um GitHub App da organização, com device flow ligado. Sem ele, use um token fine-grained só no repositório do vault, com Contents e Pull requests em leitura e escrita.
- **Instalador piloto sem assinatura e ainda não testado num Windows.** O `.exe` foi gerado num Mac, e o app empacotado só foi conferido no Mac. O OCR também só foi conferido no Mac: o onnxruntime e o OpenCV carregam DLLs no Windows, e isso não foi testado. O workflow do GitHub Actions monta, instala e confere o app no Windows, mas esse teste ainda não rodou em nenhuma execução.
- **Visual C++ no Windows.** O onnxruntime, que roda o OCR, carrega o `msvcp140.dll` do Visual C++ 2015-2022, e o pacote não o traz. Numa máquina sem esse runtime, o OCR não carrega: a página digitalizada volta ao aviso antigo, entra como figura e a conferência manda revisar. Confirme isso no teste de campo.
- **Primeira abertura de um vault mantido à mão.** O app pode propor regenerar vários `index.md`, porque passa a escrevê-los no formato dele. Confira a mudança antes de publicar.

## Segurança

- A janela roda com `contextIsolation`, `sandbox` e sem Node.
- A interface só chama os métodos listados em [`apps/desktop/src/shared/api.ts`](apps/desktop/src/shared/api.ts), e a política de segurança de conteúdo (CSP) do build não permite script inline.
- O token do GitHub fica no `safeStorage` do Electron (Keychain no Mac, DPAPI no Windows) e não aparece em logs nem no diagnóstico.
- Nada vai direto para a branch principal: toda publicação é uma proposta para revisão.
- O worker Python não acessa a rede. No app empacotado ele roda com `-I`, para o Python da máquina não interferir.
- No app empacotado, os fuses do Electron desligam o modo `ELECTRON_RUN_AS_NODE`, o `NODE_OPTIONS` e os argumentos de depuração, e o app só carrega código do `app.asar`.

### Esteira no GitHub Actions

Os relatórios de cada execução ficam em **Artifacts**, na aba Actions do repositório. O resumo de cada job aparece no painel da execução.

- [`seguranca.yml`](.github/workflows/seguranca.yml) roda em cada pull request, em cada push na `main` e toda segunda-feira:
  - **Dependências:** OSV-Scanner sobre o `package-lock.json` e o `requirements-runtime.txt`, que fixa os pacotes Python por versão e hash.
  - **Segredos:** gitleaks no histórico de commits. É a única verificação que derruba a execução, e só quando acha um segredo.
  - **Código:** Semgrep com as regras públicas de JavaScript, TypeScript e Python.
  - **Licenças:** inventário das dependências npm de produção, com a licença que cada uma declara.
- [`instalador-windows.yml`](.github/workflows/instalador-windows.yml) monta o instalador e o portátil, testa os dois no Windows, confere o app instalado e gera o SBOM do que foi empacotado. O Grype varre esse SBOM contra vulnerabilidades, e o SHA-256 dos três arquivos fica registrado.

O SBOM do pacote cobre o Python embutido e os arquivos soltos no disco. O código JavaScript fica dentro do `app.asar`, por isso as dependências JavaScript são conferidas pelo lockfile, na varredura de dependências.

Hoje, os achados de vulnerabilidade e de código só geram relatório. O limite de gravidade que deve falhar a execução ainda não foi decidido.

Uma execução verde não prova que o app é seguro. A auditoria de segurança feita antes desta esteira ainda tem achados abertos, o instalador não é assinado, e o runner do GitHub não tem o proxy nem o antivírus da empresa.
