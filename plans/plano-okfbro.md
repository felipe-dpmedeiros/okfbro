# Plano do OKFBro: app desktop para gestão de vaults OKF

> **Status:** em construção. O protótipo das Fases 1 a 3 ficou pronto em 12/12/2026 e ganhou o OCR em 14/12/2026: veja a [seção 14](#14-estado-do-protótipo-14122026) e o [README](../README.md).
> **Base:** relatório de pesquisa em [reports/App desktop para gestão de OKF.md](<../reports/App desktop para gestão de OKF.md>) e notas em `research_notes/`.
> **Alvo:** Open Knowledge Format **v0.3** (versão final de 18/11/2026). A spec fica em `github.com/open-knowledge-format/open-knowledge-format`.

## 1. Resumo

O OKFBro é um app desktop que converte PDF, Word e PowerPoint em conceitos OKF rastreáveis até a página de origem. Ele guarda cada versão da fonte com a data do documento, atualiza o Markdown já curado quando o PDF muda e publica no GitHub sempre por branch e pull request. O usuário não precisa instalar Git nem Python, nem configurar proxy.

A mudança de fundo é tirar o modelo de linguagem do caminho crítico. Conversão, verificação, index, log e publicação viram código determinístico. A IA fica opcional, para tarefas curtas, e o M365 Copilot passa a consumir os bundles publicados em vez de produzi-los.

## 2. Princípios

1. **Determinístico primeiro.** Extração, limpeza, index, log, validação e merge funcionam sem IA. A IA é opcional, vem desligada e nunca marca conteúdo como verificado.
2. **Local e offline.** O documento só sai da máquina para o GitHub, ou para um provedor de IA que a equipe tenha ligado de propósito.
3. **Nada a instalar.** Python, modelos e Git vêm dentro do app. Proxy e certificados vêm do Windows.
4. **Nada direto na main.** Toda publicação é uma proposta: branch, commit único e PR com relatório.
5. **Uma regra, um lugar.** O mesmo validador roda no app, na linha de comando, no GitHub Action e no servidor MCP.
6. **Tudo rastreável.** Cada bloco de Markdown aponta para a página e a posição no PDF. Cada fonte tem hash, datas e versão.
7. **Um documento por vez.** Fila única, prioridade baixa e um worker que desliga quando fica ocioso.

## 3. Dores da equipe e a resposta do app

| Dor | Resposta do OKFBro | Fase |
|---|---|---|
| Modelo fraco se perde em tarefas longas; não gera zip nem index | Pipeline determinístico; index, log e zip gerados por código | 1, 2 |
| Limite de anexos; não aceita pasta nem zip | Importa pastas inteiras e lotes, sem limite | 3 |
| Memória do Copilot e WorkIQ lendo todo o OneDrive | Processamento local; o app só lê os arquivos escolhidos; a IA opcional recebe só o documento da vez | 2, 6 |
| Index e log atualizados à mão | Gerados a partir do frontmatter; o CI confere | 1 |
| Nomes parecidos confundem o índice | Identidade por hash e similaridade de conteúdo, não por nome; nomes gerados pelo app | 1, 2 |
| Sem homologação; erro de publicação exige cancelamento | Prévia do vault, validação local e no CI, PR obrigatório; "Desfazer publicação" abre um PR de revert | 3 |
| Atualizar documento publicado exige apagar e subir de novo | A nova versão do PDF entra por merge de 3 vias no mesmo arquivo, preservando as edições | 4 |
| Imagens e arquiteturas sem padrão | Padrão de figuras com descrição obrigatória e Mermaid opcional | 2, 3 |
| Máquina lenta | Um documento por vez, prioridade baixa, OCR só onde precisa | 2, 3 |
| Git, proxy e autenticação sem documentação | Nada a instalar; login com código no navegador; tela de diagnóstico | 3 |
| Confusão entre branch antiga e nova | Branch legada arquivada já; o app parte da branch padrão lida pela API e o usuário nunca escolhe branch | Agora, 3 |
| Melhorias só pelo Teams | Formulários de issue no repositório e botão "Sugerir melhoria" no app | Agora, 3 |
| Sem dono nem escopo do vault | CODEOWNERS por equipe, escopo declarado e guia de contribuição | Agora |
| Segurança sem roadmap | `okfbro scan` antes de publicar: rótulo de sigilo, segredos, dados pessoais e injeção de prompt | 3, 5 |
| Poucas pessoas dão suporte | Bases de merge e mapas de origem versionados no repositório, diagnóstico exportável, CLI e skills para agentes | 3, 6 |

> A pesquisa corrigiu duas percepções. A memória do Copilot pode ser desligada pelo usuário e pelo admin do tenant, mas não pode ser auditada. E a Microsoft não documenta o limite de cerca de 3 PDFs por mensagem; fala só em limites de "uso justo". Nada disso muda o plano.

## 4. Arquitetura

```mermaid
flowchart LR
  subgraph APP[OKFBro no computador]
    UI[Interface React] -->|IPC tipado| MAIN[Processo principal Electron]
    MAIN --> FILA[Fila - um documento por vez]
    FILA -->|JSON-RPC via stdio| PY[Worker Python embutido]
    PY --> DOC[Docling, pypdfium2 e RapidOCR offline]
    MAIN --> CORE[okf-core - validador, índice, log, merge]
    MAIN --> CAT[Catálogo SQLite]
    MAIN --> LIB[Biblioteca de fontes por SHA-256]
  end
  MAIN -->|rede do Chromium com proxy do Windows| API[API do GitHub]
  API --> REPO[Repositório do vault]
  REPO --> CI[GitHub Action com o mesmo validador]
  CORE -.-> CLI[CLI e servidor MCP]
  CLI -.-> AG[Copilot e Claude Code]
  IA[IA opcional - local ou endpoint aprovado] -.-> PY
```

- **Interface (React + TypeScript):** Biblioteca, Revisão, Atualização, Vault, Publicar e Diagnóstico.
- **Processo principal (Electron):** fila de tarefas, catálogo SQLite, biblioteca de fontes e chamadas ao GitHub pela rede do Chromium, que já usa o proxy, o PAC, a autenticação NTLM/Kerberos e os certificados do Windows.
- **Worker Python embutido:** Python 3.12 standalone com pypdfium2 e RapidOCR pré-instalados e modelos offline; o Docling fica de fora do instalador. Conversa com o app por JSON-RPC via stdio e não acessa a rede.
- **okf-core (TypeScript):** validador, gerador de index e log e merge de 3 vias. O mesmo pacote alimenta a CLI, o GitHub Action e o servidor MCP.

## 5. Como organizar

### 5.1 No repositório (o bundle OKF)

```text
<repositório-do-vault>/
├── index.md                      # raiz do bundle: okf_version "0.3", título, descrição, licença + lista gerada
├── log.md                        # gerado: "## AAAA-MM-DD", data mais recente primeiro
├── AGENTS.md                     # instruções para agentes; não é conceito (não tem type)
├── arquitetura/                  # exemplo de pasta temática (taxonomia: decisão 4)
│   ├── index.md                  # gerado, sem frontmatter
│   ├── sistema-x-arquitetura.md  # conceito curado, um por documento-fonte
│   └── assets/sistema-x-arquitetura/p07-fig1.png
├── processos/ …
├── references/originais/         # PDFs como assets do bundle, só se o acervo for pequeno (decisão 2)
├── .okfbro/                      # ignorado pelos consumidores OKF porque começa com ponto
│   ├── config.yaml               # taxonomia de pastas, tipos permitidos, política do scan
│   ├── rules/                    # as 63 regras da equipe, versionadas
│   ├── sources/<doc-id>.yaml     # todas as versões: sha256, nome original, datas, onde está o PDF
│   ├── base/<doc-id>.md          # conversão intocada da versão sincronizada (base do merge)
│   ├── sourcemaps/<doc-id>.json  # bloco do Markdown → página e caixa no PDF
│   └── changes/<proposta>.md     # fragmento de log de cada proposta
└── .github/
    ├── CODEOWNERS
    ├── ISSUE_TEMPLATE/           # melhoria, nova fonte, segurança
    └── workflows/okf.yml         # valida no PR; regenera index e log depois do merge
```

- **1 documento-fonte = 1 conceito** por padrão. Dividir documentos grandes por seção fica para depois (decisão 5).
- **Nome de arquivo:** o app gera, em minúsculas, sem acento, palavras separadas por hífen e único mesmo ignorando maiúsculas (Windows e macOS não diferenciam, a spec sim). O nome original do arquivo vira só metadado.
- **`x-okfbro-id`:** o caminho continua sendo o ID do conceito na spec. O `x-okfbro-id` só liga o conceito aos registros em `.okfbro/`, mesmo se alguém renomear o arquivo pelo site do GitHub.
- **`.okfbro/` começa com ponto**, então os consumidores OKF o ignoram (spec §3.2). Mesmo assim ele viaja com o repositório. Por isso qualquer pessoa da equipe consegue atualizar qualquer documento: a base do merge e o mapa de origem não ficam no laptop de quem converteu.
- **`index.md` e `log.md` nunca são editados à mão.** O log segue a v0.3: `## AAAA-MM-DD`, data mais recente primeiro, sem frontmatter. Títulos no estilo Karpathy (`## [data] ingest | ...`) são erro `E005`.
- **Links** são sempre relativos, em Markdown. Na v0.3, `[[wikilinks]]` não contam como links; o app converte.

### 5.2 Frontmatter de um documento convertido

```yaml
---
type: Reference
title: Arquitetura do Sistema X
description: Visão de arquitetura do Sistema X, convertida do documento oficial versão 3.
tags: [arquitetura, sistema-x]
status: draft
x-okfbro-id: "doc_01JF8Q2Z7K"
x-okfbro-label: "<GUID do rótulo do Purview, se houver>"
generated: { by: "okfbro/0.1.0", at: "2026-12-12T10:00:00-03:00" }
sources:
  - id: sistema-x-pdf
    resource: /references/originais/sistema-x-arquitetura-v3.pdf   # ou o link do anexo da release
    title: Arquitetura do Sistema X v3 (PDF oficial)
    author: "team:arquitetura"
    last_modified: "2026-11-30"                                     # data do documento
    x-okfbro-filename: "Arquitetura Sistema X v3 FINAL (1).pdf"
    x-okfbro-sha256: "sha256:<hash do arquivo>"
    x-okfbro-version: "3.0"
    x-okfbro-effective: "2026-12-01"
    x-okfbro-pages: 42
    x-okfbro-converter: "docling/2.158.0+opts:<hash>"
---
```

- A **data do documento** vai em `sources[].last_modified`, que a spec define como a data em que a própria fonte mudou.
- **Hash, nome original, versão, vigência, páginas, conversor e rótulo de sigilo** não têm campo na spec. Por isso vão como extensões `x-okfbro-*`, que a v0.3 permite inclusive dentro da entrada de `sources`. Se as propostas de `digest`, `revision` ou `retrieved` virarem padrão, o app migra.
- No corpo, as afirmações importantes citam a fonte com uma nota de rodapé cujo rótulo é o `id` da fonte (`[^sistema-x-pdf]`). A página vai no texto da nota, porque a spec não tem campo para página.
- `verified` só recebe `human:<id>` quando a pessoa clica em **Verificar**, com o id que ela mesma configurou. Nesse momento o app muda `status` para `stable` e, se a equipe tiver cadência de revisão, preenche `stale_after`.
- Como a v0.3 só conta verificações posteriores a `generated.at`, uma nova versão da fonte derruba o documento para "não verificado" até alguém revisar. É exatamente o comportamento desejado.

### 5.3 No computador (área de trabalho local)

```text
OKFBro/                               # %APPDATA% no Windows, Application Support no macOS
├── okfbro.db                         # catálogo SQLite
├── library/sha256/ab/abcd…ef.pdf     # cada arquivo-fonte guardado uma única vez, pelo conteúdo
├── conversions/<doc-id>/<versão>/    # docling.json, puro.md, assets/, fidelidade.json
├── repos/                            # cópia local do vault, só no modo avançado com Git
└── logs/                             # usados no pacote de diagnóstico
```

O catálogo separa o documento estável das suas versões, que são imutáveis:

- **Documento:** id, título, dono, área e caminho do conceito no vault.
- **Versão:** sha256, nome original, data do documento, início de vigência, data de aprovação, rótulo de versão, data de importação, quem importou, rótulo de sigilo e páginas.
- **Conversão:** motor, versão e opções, mais as métricas de fidelidade.
- **Proposta:** conceitos tocados, branch, PR e estado.

Duas regras evitam erros sutis. A versão "mais recente" é definida pela vigência e depois pela data do documento, nunca pela ordem de chegada. E a base de um merge é sempre a versão com que o texto curado foi sincronizado pela última vez, não "a anterior por data".

### 5.4 Padrão de imagens

```markdown
![Figura 3: visão de componentes do Sistema X](assets/sistema-x-arquitetura/p07-fig1.png)

> **Descrição da figura 3 (p. 7):** o portal envia pedidos ao serviço de pagamentos,
> que consulta o antifraude e grava no banco de transações.
```

- O recorte fica em `assets/<conceito>/p<página>-fig<n>.png`, e a legenda curta vai no texto alternativo. O recorte original é sempre preservado.
- **A descrição em texto logo abaixo é obrigatória.** Agentes não leem imagens embutidas, e a importação do Knowledge Catalog descarta tudo que não é `.md`.
- Diagramas de arquitetura podem ganhar um bloco `mermaid` transcrito, com o selo "gerado automaticamente, não verificado" até alguém confirmar.
- Imagem sem descrição, ou com descrição ainda não verificada, é erro de validação.

## 6. Pipeline de conversão

```mermaid
flowchart TD
  A[PDF, DOCX ou PPTX] --> B[Entrada - hash, duplicata, nova versão, datas, rótulo de sigilo]
  B --> C[Extração determinística com Docling]
  C --> D{Página sem camada de texto?}
  D -->|sim| E[OCR local com RapidOCR]
  D -->|não| F[Limpeza - cabeçalhos, rodapés, hifenização, texto oculto]
  E --> F
  F --> G[Figuras - recortar, legendar, descrever]
  G --> H[Montagem OKF - frontmatter, fontes, mapa de origem]
  H --> I[Auditoria com a camada de texto do PDF - pypdfium2]
  I --> J[Validação - OKF v0.3, 63 regras da equipe, regras do app]
  J --> K[okfbro scan - rótulo, segredos, dados pessoais, injeção]
  K --> L[Revisão humana lado a lado]
  L --> M[Proposta de publicação]
  X[IA opcional, desligada por padrão] -.-> E
  X -.-> G
  X -.-> I
```

- A ordem é a que a equipe já tinha definido: extração determinística, depois modelo para OCR e verificação, depois filtro, sempre um documento por vez.
- **A auditoria não usa IA.** A camada de texto do PDF, lida com o pypdfium2, serve de verificador independente do Docling. Por página, o app mede a cobertura (quanto do texto do PDF chegou ao Markdown; 0,97 é o limiar inicial, a calibrar no acervo) e o texto inventado (palavras do Markdown que não existem no PDF). Também confere cabeçalhos e rodapés vazados, títulos contra o sumário do PDF, linhas e colunas de cada tabela e a ordem de leitura. Páginas reprovadas vão para a fila de revisão.
- **O app lista o que descartou.** O Docling separa cabeçalhos e rodapés numa camada à parte e já foi visto descartando uma nota de rodapé de verdade, então nada some em silêncio.
- O corpo é gravado com uma frase por linha. O Markdown renderiza igual, e o diff do PR mostra frases em vez de parágrafos inteiros.
- A conversão também é salva intocada, sem edição humana, para servir de base nas próximas atualizações.

## 7. Quando o PDF muda

```mermaid
flowchart LR
  V1[PDF versão 1] --> B1[Conversão intocada v1 - base]
  B1 --> CUR[Markdown curado no vault]
  ED[Edições humanas] --> CUR
  V2[PDF versão 2] --> B2[Conversão intocada v2]
  B1 --> M{Merge de 3 vias por bloco}
  CUR --> M
  B2 --> M
  M -->|sem conflito| AP[Trechos aplicados e marcados para revisão]
  M -->|com conflito| CF[Tela com as três versões]
  AP --> PR[Proposta com status draft]
  CF --> PR
  PR --> NB[Após o merge do PR, a v2 intocada vira a nova base]
```

- **Base** é a conversão intocada da versão já sincronizada (`.okfbro/base/`). **Curado** é o conceito publicado, com as edições humanas. **Novo** é a conversão intocada da nova versão. É o padrão "vendor branch", o mesmo de `git merge-file curado base novo`.
- **Merge por bloco, não por linha.** O app alinha os blocos do Markdown por caminho de títulos, tipo e similaridade e só então faz o merge palavra a palavra dentro de cada bloco, com node-diff3. Um merge linha a linha transformaria em conflito qualquer parágrafo tocado pelos dois lados.
- **Merge limpo não é merge aprovado.** Todo bloco cuja origem mudou fica como "revisar", como nas ferramentas de tradução.
- **A tela mostra em cima a mudança na fonte** (conversão antiga contra a nova, só leitura) e embaixo a proposta para o texto curado, com aceitar ou rejeitar por trecho. Nos conflitos, mostra as três versões. Mudanças só em rodapé e numeração entram como baixa prioridade.
- **O diff entre PDFs** junta todas as páginas num único fluxo de palavras, com página e posição de cada uma. Assim páginas inseridas ou removidas não bagunçam a comparação, e as mudanças aparecem destacadas nos dois PDFs.
- **Se o conversor mudou de versão ou de opções**, o app reconverte a versão antiga antes do merge. Sem isso, o ruído do conversor se mistura com a mudança real. Por isso os bytes de todas as versões ficam guardados.
- **O caminho do arquivo não muda**, então os links de outros conceitos continuam válidos e nada é apagado e reenviado. `status: deprecated` com `superseded_by` só entra quando o documento é substituído por outro diferente.
- **Documentos já publicados não têm base.** Para eles, uma reconciliação única em duas vias compara o Markdown curado com a conversão do PDF atual, seção por seção. Depois de aprovada, essa conversão vira a base das próximas versões.

## 8. Publicação segura

```mermaid
sequenceDiagram
  actor U as Usuário
  participant A as OKFBro
  participant G as GitHub
  participant C as GitHub Action
  U->>A: Publicar proposta
  A->>A: Validar, rodar o scan e gerar a prévia do vault
  A->>G: Ler a branch padrão e criar a branch da proposta
  A->>G: Commit único com todos os arquivos
  A->>G: Abrir PR em rascunho com relatório
  U->>A: Enviar para revisão
  A->>G: Marcar PR como pronto e acionar CODEOWNERS
  G->>C: Rodar okfbro validate e okfbro scan
  C-->>G: Check obrigatório
  G-->>A: Status de checks e revisões
  U->>G: Code owner aprova e faz o merge
  C->>G: Regenerar index.md e log.md
  Note over A,G: Desfazer publicação abre um PR de revert
```

- **Modo padrão, sem Git local:** a API do GitHub cria a branch `proposals/<usuário>/<id>`, grava um commit único e assinado com todos os arquivos (`createCommitOnBranch`), abre o PR, acompanha os checks e faz o revert (`revertPullRequest`). Se a branch mudou no meio do caminho, a API devolve `STALE_DATA`, e o app relê a branch e reaplica as edições.
- **PR nasce em rascunho**, porque o CODEOWNERS não é acionado em rascunhos. O corpo do PR é escrito pelo app (mudanças, fontes e datas, fidelidade, validação), porque PRs abertos pela API não usam o template do repositório.
- **Prévia do vault:** o app valida o estado "main + proposta" inteiro antes de abrir o PR, e o CI repete a validação no merge commit do PR e publica um resumo do que muda. Isso substitui a homologação que não existe.
- **Index e log:** cada proposta grava só um fragmento em `.okfbro/changes/`, com nome único, e um único escritor regenera `index.md` e `log.md` depois do merge. No MVP, o próprio app regenera os dois no PR e o CI confere com `okfbro index --check`.
- **Main protegida por ruleset:** PR obrigatório, aprovação do code owner, aprovação de outra pessoa para o último push, conversas resolvidas, squash com histórico linear, sem force-push.
- **Registro de publicação:** cada publicação, ou cada lote diário, vira uma release imutável, que também pode carregar os PDFs de origem (decisão 2).

O app fala a língua do conteúdo, não a do Git:

| No app | No GitHub |
|---|---|
| Rascunho | Branch com PR em rascunho |
| Enviado para revisão | PR pronto, com revisão pedida aos code owners |
| Aprovado | Revisões aprovadas e checks verdes |
| Publicado | Merge na main |
| Retirado | PR fechado e branch apagada |
| Desfeito | PR de revert mesclado |

## 9. Stack escolhida

| Camada | Escolha | Por quê | Descartado |
|---|---|---|---|
| Shell | Electron 45 + electron-vite + electron-builder (versão maior fixada) | A rede do Chromium já resolve proxy, PAC, NTLM/Kerberos e certificados do Windows | Tauri 2: o Python embutido anula a vantagem de tamanho, e WebView2 e PAC são riscos |
| Monorepo | npm workspaces | Já vem com o Node; nada a instalar na máquina corporativa | pnpm (decisão revista no protótipo) |
| Interface | React. No protótipo, a página vem renderizada pelo pypdfium2 e o editor é próprio (textarea com marcas). CodeMirror 6 com `@codemirror/merge` e pdf.js entram com a tela de atualização (Fase 4) | Editor leve com diff; PDF com destaques por posição | Monaco, mais pesado |
| Python | python-build-standalone 3.12 em `extraResources`, dependências e bytecode no build | Nada é baixado na máquina do usuário; partida rápida | PyInstaller (falso positivo de antivírus), uv no primeiro uso, Pyodide |
| Conversão | Docling (MIT); RapidOCR (Apache-2.0) só em páginas sem texto; pypdfium2 (BSD/Apache) como auditor | Melhor motor com licença totalmente permissiva, com página e caixa por bloco | PyMuPDF (AGPL), Marker (pesos com restrição comercial), MinerU (licença própria), MarkItDown (não reconhece títulos) |
| IPC | JSON-RPC por linhas via stdio, nas convenções do MCP | Sem porta aberta; progresso, cancelamento e reinício definidos | HTTP local, ZeroMQ, gRPC |
| GitHub | Cliente próprio e fino (REST + GraphQL, sem dependências) sobre `net.fetch` do Electron; dugite só no modo local | Sem Git instalado nem clone; usa poucas rotas, então não compensa o peso do Octokit | Octokit (revisto no protótipo), simple-git (exige Git), nodegit (parado), isomorphic-git (sem LFS) |
| Login | GitHub App com device flow; token no `safeStorage` assíncrono | Fluxo recomendado para apps desktop; sem segredo no binário; tokens que expiram | Token pessoal colado à mão |
| Merge | node-diff3 (MIT) por bloco; `git merge-file` opcional | Semântica diff3 madura, sem depender de Git | merge3 (GPL) |
| Similaridade | SHA-256 dos bytes, hash do texto normalizado e MinHash | Acha duplicata e "nova versão de um documento existente" | Comparar só nomes |
| Catálogo | SQLite | Local, um arquivo só | — |
| Instalação | NSIS por usuário onde o AppLocker permitir; MSI por máquina via Intune | Sem admin, ou gerenciado pelo TI | Executável portátil |
| Assinatura | Azure Artifact Signing se a empresa for elegível; senão certificado OV ou CA interna distribuída pelo TI | Reputação no SmartScreen e regras de publicador no AppLocker | Certificado EV (não dá mais reputação imediata) |

## 10. Plano de execução

### Agora, sem esperar o app

- [ ] Criar um ruleset na main: PR obrigatório, aprovação de code owner, sem force-push e sem exclusão.
- [ ] Criar o CODEOWNERS com equipes: mantenedores para todo o vault, especialistas por pasta e administradores para `.github/`, `AGENTS.md`, skills e `.mcp.json`.
- [ ] Criar três formulários de issue: melhoria de conhecimento, nova fonte e relato de segurança.
- [ ] Proteger ou arquivar a branch legada que confunde quem clona.
- [ ] Rodar o `validate.py` oficial do OKF em cada PR, até o `okfbro validate` substituí-lo.

### Fase 0: protótipo de campo e preparação

- [ ] Trazer para este repositório os artefatos do trabalho: `validador-okf/index.html` (63 regras), `okf-ci-local`, os 18 OKFs de teste e as instruções do agente do Copilot.
- [ ] Montar um corpus de teste com PDFs reais sem dados sensíveis: só texto, com tabelas, escaneado, com diagramas de arquitetura e duas versões do mesmo documento.
- [x] Ler o `validate.py` oficial e portar os códigos E/W/I para o `okf-core`, com paridade conferida em `scripts/parity`.
- [ ] Ler o Knowledge Compiler do Google (Apache-2.0) e decidir o que reaproveitar.
- [ ] Construir um protótipo mínimo: Electron com o Python embutido convertendo um PDF real com Docling e abrindo um PR de teste pela API. *Em parte:* o app empacotado converte e faz OCR com o Python embutido (python-build-standalone 3.12, motor pypdfium2 e RapidOCR), conferido num Mac, e o fluxo de PR está testado contra um GitHub simulado. Faltam o Docling, um PR num repositório real e rodar o app num Windows.
- [ ] Rodar o protótipo num notebook corporativo comum e responder: o AppLocker ou o WDAC deixam rodar o app e o `python.exe` a partir do perfil do usuário?
- [ ] Responder: o proxy exige NTLM ou Kerberos, e a API e o envio de anexos de release passam pela rede do Electron?
- [ ] Responder: quantos segundos por página o Docling leva nessa máquina, e o modo ONNX do `docling-slim` dispensa o PyTorch?
- [ ] Responder: como os rótulos do Purview aparecem nos PDFs da empresa?
- [ ] Responder: qual plano do GitHub está em uso (merge queue e regras de push dependem dele), e a organização deixa registrar um GitHub App?
- [ ] Responder: a empresa é elegível ao Azure Artifact Signing, ou precisa de certificado OV ou CA interna?
- [ ] Responder as decisões em aberto da seção 12.
- [x] Criar o monorepo (npm workspaces): `apps/desktop`, `packages/okf-core`, `packages/okf-cli`, `packages/worker-client`, `packages/github` e `python/worker`. O `okf-mcp` fica para a Fase 6.

### Fase 1: núcleo OKF (já resolve dores antes do app existir)

- [ ] `okf-core`: ler e gravar frontmatter YAML 1.2 preservando comentários, aspas, ordem e chaves desconhecidas. *Em parte:* a leitura (YAML 1.2 core, chave repetida) e a gravação de conceitos novos estão prontas; falta editar um frontmatter existente sem perder comentários.
- [x] Modelo de bundle v0.3: detecção de conceitos e assets, resolução de links e fallback para bundles v0.1 e v0.2, com regras despachadas pelo `okf_version`.
- [ ] Validador com os mesmos códigos E/W/I do `validate.py` oficial, corrigindo os falsos positivos conhecidos e acrescentando wikilinks, imagens inexistentes, colisões de maiúsculas, `.mdx` e arquivos que não são UTF-8. *Em parte:* só falta o aviso de `.mdx`; o resto está nas regras X301, X302, X306 e X307, e as divergências de propósito estão em `scripts/parity`.
- [ ] Portar as 63 regras da equipe para o mesmo motor, com testes que comparam o resultado com o validador HTML antigo.
- [x] Gerador determinístico de `index.md` em todas as pastas e de `log.md`, preservando o frontmatter da raiz. O log é montado a partir de fragmentos em `.okfbro/changes/`, então duas propostas não brigam pelo mesmo arquivo.
- [x] Detector de nomes e títulos parecidos e de caminhos que só diferem por maiúsculas (regras X306, X308 e X309).
- [ ] `okfbro migrate`: levar o vault atual para a v0.3 (log em `## AAAA-MM-DD`, wikilinks viram links relativos, `okf_version` na raiz, `timestamp` vira `generated`).
- [ ] CLI com `okfbro validate`, `okfbro index --check` e `okfbro export-zip` (pacote zip com relatório HTML). *Em parte:* `validate`, `index`, `log`, `list` e `rules` prontos; falta o `export-zip`.
- [ ] Gerar também um validador em HTML único a partir do `okf-core`, para substituir o `validador-okf` atual.
- [ ] GitHub Action que roda `okfbro validate` em `pull_request` e `merge_group`.

### Fase 2: worker Python e pipeline de conversão

- [ ] Empacotar o python-build-standalone 3.12 com dependências fixadas, bytecode pré-compilado e modelos do Docling offline. *Em parte:* o `apps/desktop/scripts/prepare-python.py` monta o Python 3.12 com SHA-256 conferido, o pypdfium2 travado por hash e o bytecode pré-compilado, para Windows x64 e Mac arm64; faltam o Docling e os modelos dele.
- [x] Servidor JSON-RPC via stdio com progresso, cancelamento em duas etapas (aviso entre páginas, depois matar e reiniciar), logs no stderr e reinício após falha.
- [ ] Entrada: SHA-256, hash do texto normalizado, MinHash para "é nova versão de um documento existente?" e leitura das datas e do rótulo de sigilo. *Em parte:* SHA-256, duplicata no vault e data do documento prontos.
- [ ] Extração com Docling e OCR com RapidOCR só nas páginas sem texto, em português e inglês. *Em parte:* OCR com RapidOCR só nas páginas sem texto, com o modelo PP-OCRv6 para português, dentro do instalador; o inglês não foi medido e o Docling segue opcional. Motor próprio com pypdfium2 para o resto (títulos por tamanho e negrito, listas, parágrafos, figuras).
- [ ] Limpeza: cabeçalhos, rodapés, números de página, hifenização, Unicode NFC, caracteres invisíveis (tag, largura zero, controle de direção) e texto oculto no PDF. *Em parte:* cabeçalhos, rodapés e hífen de fim de linha marcado no PDF prontos.
- [x] Figuras: recortar para `assets/<conceito>/p<página>-fig<n>.png`, com legenda e descrição pendente.
- [x] Montagem OKF: frontmatter com `x-okfbro-*`, corpo com uma frase por linha e conversão intocada salva como base.
- [ ] Mapa de origem: cada bloco do Markdown aponta para a página e a caixa no PDF, por âncoras estáveis. *Em parte:* cada bloco aponta para as linhas e as páginas; faltam a caixa e as âncoras.
- [ ] Auditoria com pypdfium2: cobertura e texto inventado por página, cabeçalhos e rodapés vazados, títulos contra o sumário, tabelas, ordem de leitura e lista do que foi descartado. *Em parte:* cobertura e texto sem origem por página, trechos que faltam, números e lista de linhas descartadas.
- [ ] Converter DOCX e PPTX pelo mesmo pipeline, usando o texto do XML do documento como auditor, com testes no corpus. *Em parte:* DOCX pronto (só biblioteca padrão); falta PPTX.

### Fase 3: app desktop (MVP, ciclo completo de um documento novo)

- [x] Shell Electron com electron-vite, React e TypeScript; IPC tipado com `contextIsolation` e `sandbox`.
- [ ] Fila de tarefas no processo principal: um documento por vez, prioridade baixa, metade dos núcleos e worker que desliga quando ocioso. *Em parte:* um pedido por vez, cancelamento e worker que desliga quando ocioso; faltam prioridade e limite de núcleos.
- [x] Primeiro uso: escolher o host do GitHub, fazer login por device flow, escolher o repositório e ler a branch padrão; token no `safeStorage`. Testado contra um GitHub simulado; falta testar com o GitHub App da organização.
- [ ] Tela de Diagnóstico (proxy resolvido, cadeia de certificados, GitHub e worker) com exportação de um pacote de suporte. *Em parte:* proxy, API do GitHub, login, repositório, worker e cofre, com relatório para copiar; faltam a cadeia de certificados e o pacote de suporte.
- [ ] Biblioteca: importar arquivos e pastas em lote, ficha do documento (datas, versão e dono) e histórico de versões. *Em parte:* lote de arquivos (arrastar ou escolher), ficha e histórico da fonte em `.okfbro/sources/`; faltam pastas e a tela de histórico.
- [x] Revisão lado a lado: pdf.js com destaques e editor CodeMirror, rolagem sincronizada pelo mapa de origem e semáforo por página. *No protótipo:* página renderizada pelo pypdfium2, editor próprio com marcas nas linhas sem origem, página que acompanha o cursor e barras de cobertura por página.
- [ ] Painel de figuras: texto alternativo, descrição e Mermaid opcional; bloqueia a publicação de figura sem descrição. *Em parte:* a revisão conta as figuras sem descrição e pede confirmação para salvar.
- [ ] Navegador do vault: árvore, busca, nível de confiança de cada conceito e botão Verificar (`human:<id>`). *Em parte:* tabela com busca, filtros, confiança e achados por conceito; faltam a árvore e o botão Verificar.
- [ ] `okfbro scan` antes de publicar, primeira camada: bloquear rótulos proibidos e arquivos criptografados, e procurar segredos.
- [ ] Publicar: proposta, validação, scan e prévia do vault, branch e commit único, PR em rascunho com relatório e acompanhamento dos checks. *Em parte:* validação que bloqueia erro, branch, commit único, PR em rascunho com relatório e envios seguintes na mesma proposta; faltam o scan, a prévia e os checks.
- [x] "Atualizar proposta" quando a main mudar: rebase da proposta e regeneração de index e log. *No protótipo:* "Trazer novidades" faz merge arquivo a arquivo na cópia de trabalho, regenera index e log e pede escolha nos conflitos; uma proposta incorporada ou fechada é detectada.
- [ ] "Desfazer publicação": PR de revert com um clique.
- [ ] Botão "Sugerir melhoria" que abre o formulário de issue já preenchido no navegador.
- [ ] Importar o vault existente e rodar o `okfbro migrate` nele por proposta. *Em parte:* baixar o vault existente pela API está pronto; falta o `migrate`.
- [ ] Instalador piloto, no trilho de instalação definido na Fase 0. *Em parte:* NSIS por usuário, x64 e sem assinatura, gerado por `npm run dist:win` ou pelo workflow `instalador-windows.yml`; o trilho ainda não foi decidido (seção 12, item 7), e o instalador ainda não rodou num Windows.

### Fase 4: atualização de documentos (o diferencial)

- [ ] Triagem de uploads: reconhecer que um PDF novo é versão de um documento existente e confirmar datas e versão com o usuário.
- [ ] Diff por palavra entre as duas versões do PDF, num fluxo único com página e caixa, destacado nas duas visualizações.
- [ ] Alinhar blocos do Markdown por caminho de títulos, tipo e similaridade.
- [ ] Merge de 3 vias palavra a palavra dentro de cada bloco (node-diff3, com `excludeFalseConflicts`).
- [ ] Tela de atualização: mudança na fonte em cima, proposta para o texto curado embaixo, três versões nos conflitos, marca "revisar" em todo bloco afetado e fila ordenada pelas seções com mais mudanças.
- [ ] Atualizar o frontmatter: nova versão em `sources`, novo `generated.at` e `status: draft` até a verificação humana.
- [ ] Reconverter a versão antiga quando o conversor mudar de versão ou de opções.
- [ ] Reconciliação única em duas vias para os documentos já publicados, criando a primeira base de cada um.
- [ ] Aposentar e substituir conceitos com `status: deprecated` e `superseded_by`.

### Fase 5: segurança e governança completas

- [ ] Dados pessoais com reconhecedores brasileiros (CPF e CNPJ com dígito verificador, e-mail e telefone), com confirmação humana em vez de apagar sozinho.
- [ ] Relatório de higiene contra injeção de prompt no `okfbro scan`, também rodando no CI.
- [ ] Workflow pós-merge como único escritor de `index.md` e `log.md` (token de GitHub App) e criação da release da publicação.
- [ ] Check de CI que confere se cada hash de PDF citado existe no armazenamento escolhido.
- [ ] Agente guardião opcional: um modelo sem ferramentas, rede ou memória lê o PR e comenta um veredito, e a decisão final continua com o code owner.
- [ ] Testes de red team com arquivos envenenados no vault (por exemplo, com promptfoo) para confirmar que os agentes recusam comandos embutidos.

### Fase 6: IA opcional e agentes

- [ ] Camada "Assistente de IA", desligada por padrão, com três níveis por tarefa: desligada, local e endpoint corporativo compatível com a API da OpenAI. O Copilot SDK entra só com aval jurídico.
- [ ] Bloquear chamadas remotas para arquivos com rótulo confidencial e registrar provedor, modelo, região, versão do prompt e data na proveniência.
- [ ] Tarefas assistidas: descrever figuras, transcrever diagramas em Mermaid e julgar só as páginas reprovadas na auditoria, com um modelo diferente do conversor e calibrado com páginas avaliadas por pessoas.
- [ ] Nunca preencher `verified` automaticamente.
- [ ] Servidor MCP local (stdio) com converter, validar, gerar índice, escanear e comparar, devolvendo JSON compacto.
- [ ] Travar a escolha de provedor remoto na configuração local, para que um agente manipulado não mande documentos a um endereço novo.
- [ ] Versionar no vault as skills oficiais `okf-generate` e `okf-consume`, as skills do OKFBro, `AGENTS.md` e `.github/copilot-instructions.md`.

### Fase 7: distribuição

- [ ] Instalador final nos dois trilhos (NSIS por usuário e MSI por máquina), com todos os binários assinados, inclusive os `.pyd` (`signExts`). O `signExts` com `.dll` e `.pyd` já está na configuração do piloto; falta a identidade.
- [ ] Atualização pelo proxy, automática no trilho por usuário e empurrada pelo TI no trilho gerenciado.
- [ ] Ajuda embutida e guia de primeiros passos, com as três decisões que cabem ao TI documentadas (trilho de instalação, assinatura e acesso ao GitHub com a CA corporativa).
- [ ] Testes ponta a ponta com Playwright no Windows, usando o corpus de teste.

## 11. O MVP está pronto quando

- Uma pasta com 20 PDFs é importada e convertida sem intervenção, um por vez, sem travar a máquina.
- Cada documento pode ser revisado lado a lado com o PDF, com as páginas reprovadas na auditoria destacadas.
- Uma proposta vira PR sem Git instalado, atrás do proxy, com o check obrigatório passando.
- Nenhum PDF com rótulo proibido passa do `okfbro scan`.
- `index.md` e `log.md` ficam corretos sem ninguém editar à mão.

A atualização por merge de 3 vias (Fase 4) é o passo seguinte. Ela fica depois do MVP porque precisa de bases de merge já acumuladas.

## 12. Decisões em aberto

1. **GitHub:** é github.com ou Enterprise com domínio próprio? A organização deixa registrar um GitHub App? Recomendo GitHub App com device flow; o plano B é um OAuth App.
2. **PDFs da equipe:** quantos são e de que tamanho? A regra prática é: acervo pequeno, com PDFs bem abaixo de 50 MiB, vai em `references/originais/` dentro do bundle; acervo grande vai para anexos de release, com o hash no frontmatter. Git LFS fica de fora, porque não passa por proxy NTLM nem pelo caminho de commits via API.
3. **IA:** quais provedores são permitidos? Recomendo começar sem IA e ligar um endpoint corporativo depois.
4. **Vault atual:** ele é a raiz do repositório ou uma pasta `vault/`? Quais pastas e valores de `type` já existem?
5. **Granularidade:** 1 PDF vira 1 conceito, ou documentos grandes são divididos por seção?
6. **Donos do vault:** quais equipes entram no CODEOWNERS, e quem são os dois ou três mantenedores com direito de merge?
7. **Instalação e assinatura:** cada pessoa instala sozinha, sem admin, ou o TI distribui pelo Intune? Qual identidade assina o app?
8. **Consumo pelo Copilot:** o vault publicado precisa chegar a uma pasta do SharePoint para os Copilot Notebooks ou o Copilot Studio? Esse caminho ainda não foi pesquisado.
9. **Nome:** OKFBro fica como nome do produto?

## 13. Riscos para atacar primeiro

| Risco | Plano B |
|---|---|
| AppLocker bloqueia o `python.exe` no perfil do usuário | Instalação por máquina via TI, com regra de publicador para o app assinado |
| Docling com PyTorch pesado demais para o notebook | `docling-slim` com ONNX; desligar estrutura de tabelas quando não houver tabelas |
| Proxy com autenticação NTLM ou Kerberos | O modo API pela rede do Electron deixa de ser preferência e vira requisito; Git local e LFS ficam de fora |
| Organização não permite GitHub App | OAuth App, ou token fino com aprovação da organização |
| Empresa não é elegível ao Azure Artifact Signing | Certificado OV ou CA interna distribuída pelo TI |
| A Microsoft não documenta onde o rótulo do Purview fica no PDF | Testar em amostras reais na Fase 0; na dúvida, bloquear e pedir confirmação |
| Limite de tamanho do `createCommitOnBranch` não é documentado | Commits em lotes; PDFs pela API de releases, fora da mutação GraphQL |
| OKF ainda é pré-1.0, e a v0.4 pode quebrar algo | Regras separadas por `okf_version` e extensões `x-okfbro-*` isoladas num módulo próprio |
| O Prisment, editor OKF gratuito, já faz edição, verificação e índice | O diferencial do OKFBro é conversão com proveniência, atualização por merge e fluxo GitHub |

## 14. Estado do protótipo (14/12/2026)

**Pronto e testado:**

- `okf-core`, com validador OKF v0.3 (E/W/I e X301 a X309), índice, log por fragmentos, nível de confiança e gravação de conceitos.
- `okf-cli`.
- Worker Python, com PDF e Word, auditoria, renderização de página e cancelamento.
- Cliente do worker, com fila, cancelamento, reinício e desligamento quando ocioso.
- Cliente do GitHub, com device flow, branches, commit único, PR em rascunho, download do repositório e merge por arquivo.
- App Electron com quatro telas: Vault, Importar com revisão lado a lado, GitHub, e Ajustes e diagnóstico.
- OCR de páginas digitalizadas com RapidOCR e modelos PP-OCRv6 em português, dentro do pacote e sem rede. A auditoria trata a página lida por OCR como "conferir", e não como aprovada.
- Empacotamento com o Python 3.12 embutido, o pypdfium2, o OCR e o bytecode pré-compilado. O instalador piloto para Windows (NSIS por usuário, x64, sem assinatura) é gerado num Mac, sem Wine, ou no GitHub Actions.

**Como foi conferido:**

- 118 testes TypeScript, 21 testes do worker Python e verificação de tipos do monorepo inteiro.
- Teste de fumaça no Electron real: converte um PDF de 3 páginas, salva num vault de exemplo e valida, com 0 erros e 0 avisos. A conferência do app empacotado também lê uma página digitalizada de teste, com acentos. O PDF e o vault são gerados na hora, então o teste roda também no app empacotado.
- Conferência do app empacotado no Mac (`npm run dist:mac`): o worker embutido converte, salva e valida sem o venv, com `PYTHONHOME` e `PYTHONPATH` falsos no ambiente.
- Inspeção do instalador para Windows: ele contém o `python.exe`, o pypdfium2, o RapidOCR com os três modelos PP-OCRv6 e o ONNX Runtime, o bytecode e o `app.asar`, e os fuses do `OKFBro.exe` estão como configurados. Rodar o app num Windows fica para o workflow `instalador-windows.yml`.
- Captura da janela real.
- Revisão visual de todas as telas com dados de demonstração.

**O que mudou em relação ao plano:**

| Plano | Protótipo | Por quê |
|---|---|---|
| pnpm workspaces | npm workspaces | Já vem com o Node |
| Octokit | Cliente próprio e fino | Poucas rotas; sem dependências |
| Docling + RapidOCR | pypdfium2 e RapidOCR (PP-OCRv6, português) no instalador; Docling opcional e fora do instalador | O Docling pesa de 1,5 a 2 GB e precisa de aval antes de instalar. O RapidOCR cabe no instalador, roda offline e manteve os acentos nos testes; o modelo PP-OCRv4 que testamos antes perdia acentos |
| pdf.js + CodeMirror | Página renderizada pelo worker + editor próprio | Menos peças no MVP; CodeMirror entra na Fase 4 |
| Catálogo SQLite | Estado em JSON no perfil do app e registros em `.okfbro/` no vault | Sem dependência nativa; o histórico viaja com o repositório |
| Rebase da proposta | Merge de 3 vias por arquivo na cópia de trabalho | Funciona sem Git; o merge por bloco é a Fase 4 |
| Instalador no trilho definido na Fase 0 | Piloto NSIS por usuário, sem assinatura | O trilho e a assinatura seguem em aberto (seção 12, item 7); por usuário não pede admin e serve ao teste de campo |

**Próximos passos, em ordem:**

1. Conferir o instalador piloto num Windows: subir o repositório para o GitHub e rodar o workflow `instalador-windows.yml`, que instala, confere o app instalado e guarda o `.exe`. O onnxruntime precisa do `msvcp140.dll` do Visual C++ 2015-2022, que o pacote não traz: se a máquina não o tiver, o OCR não carrega.
2. Teste de campo num notebook corporativo com Windows, com esse `.exe`: SmartScreen, proxy, AppLocker ou WDAC e o worker Python rodando a partir do perfil do usuário.
3. Trazer o `validador-okf` (63 regras), o `okf-ci-local`, os 18 OKFs de teste e as instruções do agente do Copilot, e portar as regras.
4. Registrar o GitHub App da organização e abrir um PR de verdade num repositório de teste.
5. Medir o OCR com um corpus real de PDFs digitalizados, e decidir sobre o Docling.
6. Fase 4: atualização de documentos com merge de 3 vias por bloco, a partir das bases que o app já guarda em `.okfbro/base/`.
7. Instalador final, com assinatura, no trilho definido com o TI (Fase 7).
