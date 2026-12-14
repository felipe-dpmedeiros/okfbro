/**
 * API de demonstração: só em desenvolvimento, quando a interface abre num
 * navegador comum (sem o Electron). Dados inventados, para ver as telas.
 */
import {
  DEFAULT_SETTINGS,
  type AuditReport,
  type OcrReport,
  type BranchStatus,
  type ConceptRow,
  type ConversionSession,
  type DocumentInfo,
  type GitHubStatus,
  type ProgressEvent,
  type Settings,
  type VaultSummary,
} from '../../shared/api';
import type { ClientApi } from './api';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const CONCEPTS: ConceptRow[] = [
  { path: 'arquitetura/sistema-x.md', title: 'Arquitetura do Sistema X', type: 'Reference', description: 'Visão geral dos componentes do Sistema X.', tags: ['arquitetura'], status: 'Estável', trust: 'Revisado por pessoa', freshness: 'Em dia', sourceDate: '2026-09-14', sha256: 'sha256:3fa1' },
  { path: 'arquitetura/integracao-pagamentos.md', title: 'Integração com pagamentos', type: 'Reference', description: 'Fluxo entre o checkout e o gateway.', tags: ['pagamentos'], status: 'Rascunho', trust: 'Não verificado', freshness: '', sourceDate: '2026-10-02', sha256: 'sha256:9bc2' },
  { path: 'processos/abertura-de-chamado.md', title: 'Abertura de chamado', type: 'Process', description: 'Como abrir e classificar chamados.', tags: ['suporte'], status: 'Estável', trust: 'Confirmado por máquina', freshness: 'Vencido', sourceDate: '2025-03-20', sha256: 'sha256:11de' },
  { path: 'processos/gestao-de-mudancas.md', title: 'Gestão de mudanças', type: 'Process', description: 'Janela de mudanças e aprovações.', tags: ['mudança', 'cab'], status: 'Estável', trust: 'Revisado por pessoa', freshness: 'Em dia', sourceDate: '2026-07-01', sha256: null },
  { path: 'politicas/backup.md', title: 'Política de backup', type: 'Policy', description: 'Retenção, frequência e testes de restauração.', tags: ['segurança'], status: 'Descontinuado', trust: 'Não verificado', freshness: '', sourceDate: '2024-11-30', sha256: 'sha256:77aa' },
  { path: 'politicas/acesso-privilegiado.md', title: 'Acesso privilegiado', type: 'Policy', description: 'Quem pode ter acesso de administrador e por quanto tempo.', tags: ['segurança', 'iam'], status: 'Rascunho', trust: 'Não verificado', freshness: '', sourceDate: '2026-11-18', sha256: 'sha256:5e0f' },
];

function summary(extra: ConceptRow[] = []): VaultSummary {
  const concepts = [...CONCEPTS, ...extra];
  return {
    root: '/Users/ana/OKFBro/workspaces/github.com/empresa/vault-okf/files/vault',
    label: 'empresa/vault-okf',
    workspace: true,
    okfVersion: '0.3',
    files: concepts.length + 9,
    concepts,
    findings: [
      { path: 'arquitetura/integracao-pagamentos.md', line: 14, level: 'warning', code: 'W115', message: 'link para arquivo que não está no bundle: ../apis/gateway.md' },
      { path: 'processos/abertura-de-chamado.md', line: 3, level: 'error', code: 'E007', message: 'chave repetida no frontmatter: tags' },
      { path: 'politicas/backup.md', line: 6, level: 'warning', code: 'W123', message: 'superseded_by sem status: deprecated' },
      { path: 'politicas', line: null, level: 'info', code: 'X305', message: 'pasta com conceitos e sem index.md' },
      { path: 'arquitetura/sistema-x.md', line: 41, level: 'warning', code: 'X307', message: 'wikilink [[Gateway]] não é link em OKF; use [Gateway](gateway.md)' },
    ],
    counts: { errors: 1, warnings: 3, info: 1 },
    folders: ['', 'arquitetura', 'processos', 'politicas'],
    types: ['Policy', 'Process', 'Reference'],
    generated: extra.length > 0 ? { indexes: [], logs: [], fragments: 0, problems: [] } : { indexes: [{ path: 'politicas/index.md', status: 'create' }], logs: [], fragments: 1, problems: [] },
  };
}

const MARKDOWN = `# Arquitetura do Sistema de Pedidos

## Visão geral

O Sistema de Pedidos recebe pedidos dos canais digitais e das lojas.
Ele valida o estoque, calcula o frete e envia o pedido para o faturamento.
A disponibilidade alvo é de 99,9% ao mês.

## Componentes

- API de pedidos: recebe e valida as requisições.
- Motor de frete: calcula prazo e custo por região.
- Fila de faturamento: entrega os pedidos ao ERP em lotes de 500.

![Figura 1 da página 2](assets/arquitetura-do-sistema-de-pedidos/p02-fig1.png)

> **Descrição da figura (página 2):** PENDENTE: descreva o que a figura mostra e os textos importantes dela.

## Integrações

O sistema conversa com o ERP por mensagens assíncronas.
O gateway de pagamento responde em até 2 segundos.
Em caso de falha, o pedido volta para a fila com nova tentativa em 15 minutos.

## Segurança

Todo acesso usa autenticação corporativa.
Os dados de cartão nunca passam pelo Sistema de Pedidos.
`;

/** Documento digitalizado: a página 3 foi lida por OCR e a pessoa confere com a imagem. */
const DEMO_OCR: OcrReport = {
  engine: 'rapidocr',
  version: '3.10.1',
  model: 'PP-OCRv6 small, multilíngue (pt)',
  language: 'pt',
  dpi: 200,
  pages: [{ page: 3, lines: 14, confidence: 0.97, text: 'Regras de conciliação\n\nO extrato é comparado com o registro interno a cada lote de faturamento.' }],
};

const AUDIT: AuditReport = {
  verdict: 'revisar',
  coverage: 0.946,
  invented_ratio: 0.012,
  source_tokens: 1840,
  markdown_tokens: 1772,
  pages: [
    { page: 1, tokens: 520, coverage: 0.99 },
    { page: 2, tokens: 610, coverage: 0.97 },
    { page: 3, tokens: 0, coverage: 0 },
    { page: 4, tokens: 410, coverage: 0.81 },
    { page: 5, tokens: 300, coverage: 0.96 },
  ],
  missing_spans: [
    { page: 4, tokens: 21, text: 'Os lotes de faturamento são enviados a cada 10 minutos entre 6h e 23h; fora desse horário o envio acontece a cada hora.' },
    { page: 5, tokens: 9, text: 'A tabela 3 mostra os limites por canal.' },
  ],
  invented_spans: [{ line: 22, end_line: 22, tokens: 8, text: 'O gateway de pagamento responde em até 2 segundos.' }],
  invented_numbers: ['2'],
  missing_numbers: ['10', '23h'],
  thresholds: { coverage: 0.97, invented: 0.03 },
};

const SOURCEMAP = [
  { lines: [1, 7] as [number, number], pages: [1], kind: 'paragraph' },
  { lines: [9, 13] as [number, number], pages: [2], kind: 'list' },
  { lines: [15, 17] as [number, number], pages: [2], kind: 'figure' },
  { lines: [19, 23] as [number, number], pages: [4], kind: 'paragraph' },
  { lines: [25, 28] as [number, number], pages: [5], kind: 'paragraph' },
];

function pageSvg(page: number): string {
  const bars: string[] = [];
  let y = 120;
  const widths = [470, 455, 480, 300, 0, 470, 462, 440, 476, 210, 0, 468, 450, 470, 330];
  if (page === 3) {
    bars.push(`<rect x="62" y="110" width="470" height="600" fill="#d6d2c8"/><text x="297" y="420" font-family="Georgia" font-size="16" text-anchor="middle" fill="#8a8578">página escaneada</text>`);
  } else {
    bars.push(`<rect x="62" y="78" width="${page === 1 ? 330 : 220}" height="16" fill="#26324a"/>`);
    for (const [index, width] of widths.entries()) {
      if (width > 0) bars.push(`<rect x="62" y="${y}" width="${width}" height="7" rx="2" fill="#9aa1ad" opacity="${0.55 + (index % 3) * 0.1}"/>`);
      y += width === 0 ? 22 : 16;
    }
    if (page === 2) bars.push(`<rect x="110" y="${y + 20}" width="375" height="190" fill="none" stroke="#7c8696" stroke-width="2"/><circle cx="200" cy="${y + 115}" r="38" fill="#c7ccd6"/><rect x="270" y="${y + 80}" width="170" height="70" fill="#dfe3ea"/>`);
    y += 240;
    for (const width of widths.slice(0, 8)) {
      bars.push(`<rect x="62" y="${y}" width="${width || 380}" height="7" rx="2" fill="#9aa1ad" opacity=".6"/>`);
      y += 16;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><text x="62" y="44" font-family="Georgia" font-size="10" fill="#a0a4ad">Sistema de Pedidos · Documento de arquitetura · v3</text>${bars.join('')}<text x="533" y="810" font-family="Georgia" font-size="10" text-anchor="end" fill="#a0a4ad">${page}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createDemoApi(): ClientApi {
  let settings: Settings = { ...DEFAULT_SETTINGS, githubClientId: 'Iv23liDEMO', repository: 'empresa/vault-okf', vaultPath: 'vault' };
  let vault: VaultSummary | null = summary();
  const listeners = new Set<(event: ProgressEvent) => void>();
  const emit = (event: ProgressEvent) => listeners.forEach((listener) => listener(event));
  let github: GitHubStatus = {
    host: 'github.com',
    clientId: settings.githubClientId,
    connected: false,
    login: null,
    repository: null,
    workspace: null,
    error: null,
  };
  const docs: Record<string, DocumentInfo> = {};

  const connect = () => {
    github = {
      ...github,
      connected: true,
      login: 'ana-souza',
      repository: { nameWithOwner: 'empresa/vault-okf', defaultBranch: 'main', private: true, canPush: true, url: 'https://github.com/empresa/vault-okf' },
      workspace: {
        root: summary().root,
        commit: '8c1e2f9a0b7d6c5e4f3a2b1c0d9e8f7a6b5c4d3e',
        branch: 'main',
        downloadedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
        proposal: null,
        changes: { added: ['vault/arquitetura/sistema-de-pedidos.md', 'vault/arquitetura/assets/sistema-de-pedidos/p02-fig1.png'], modified: ['vault/arquitetura/index.md', 'vault/log.md'], deleted: [] },
        skipped: [{ path: 'docs/aux:temp.txt', reason: 'caractere que o Windows não aceita' }],
        conflicts: [],
      },
    };
    return github;
  };

  const api = {
    demo: true,
    pathForFile: (file: File) => `/Users/ana/Downloads/${file.name}`,
    onProgress(listener: (event: ProgressEvent) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async appInfo() {
      return { version: '0.1.0', electron: '45.7.0', chrome: '146', node: '24', platform: 'darwin', arch: 'arm64', userData: '/Users/ana/Library/Application Support/OKFBro', packaged: false };
    },
    async getSettings() {
      return settings;
    },
    async saveSettings(patch: Partial<Settings>) {
      settings = { ...settings, ...patch };
      return settings;
    },
    async chooseVault() {
      vault = summary();
      return vault;
    },
    async openVault() {
      vault = summary();
      return vault;
    },
    async currentVault() {
      await wait(150);
      return vault;
    },
    async rescanVault() {
      await wait(300);
      return vault ?? summary();
    },
    async writeGenerated() {
      await wait(400);
      vault = { ...(vault ?? summary()), generated: { indexes: [], logs: [], fragments: 0, problems: [] } };
      return vault;
    },
    async readVaultFile(path: string) {
      await wait(120);
      const concept = CONCEPTS.find((item) => item.path === path);
      return `---\ntype: ${concept?.type ?? 'Reference'}\ntitle: ${concept?.title ?? path}\ndescription: ${concept?.description ?? ''}\ntags: [${concept?.tags.join(', ') ?? ''}]\nstatus: draft\nsources:\n  - id: original-pdf\n    resource: /references/originais/${path.split('/').pop()?.replace('.md', '.pdf')}\n    last_modified: "${concept?.sourceDate ?? ''}"\n---\n\n${MARKDOWN}`;
    },
    async chooseDocuments() {
      return ['/Users/ana/Downloads/Arquitetura Sistema de Pedidos v3.pdf', '/Users/ana/Downloads/Procedimento de abertura de chamado.docx', '/Users/ana/Downloads/Manual escaneado 2019.pdf'];
    },
    async inspectDocument(path: string) {
      await wait(350);
      const name = path.split('/').pop() ?? path;
      const kind = name.endsWith('.docx') ? 'docx' : 'pdf';
      const info: DocumentInfo = {
        path,
        name,
        kind,
        bytes: kind === 'pdf' ? 1_830_000 : 96_000,
        sha256: 'sha256:ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12',
        pages: kind === 'pdf' ? (name.includes('escaneado') ? 12 : 5) : null,
        title: name.replace(/\.[^.]+$/, ''),
        documentDate: name.includes('2019') ? '2019-05-10' : '2026-11-30',
        pagesWithoutText: name.includes('escaneado') ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : kind === 'pdf' ? [3] : [],
        duplicateOf: name.includes('chamado') ? 'processos/abertura-de-chamado.md' : null,
      };
      docs[path] = info;
      return info;
    },
    async convertDocument(request: { path: string; folder: string; title: string }): Promise<ConversionSession> {
      const info = docs[request.path] ?? (await api.inspectDocument(request.path));
      const scanned = request.path.toLowerCase().includes('escaneado');
      for (let page = 1; page <= 5; page++) {
        emit({ scope: 'convert', done: page, total: 6, message: `convertendo: página ${page} de 5` });
        await wait(220);
      }
      emit({ scope: 'convert', done: 6, total: 6, message: 'auditando com o texto do original' });
      await wait(200);
      return {
        id: `demo-${Date.now()}`,
        info,
        slug: 'arquitetura-do-sistema-de-pedidos',
        result: {
          engine: 'basic',
          markdown: MARKDOWN,
          sourcemap: SOURCEMAP,
          figures: [{ file: 'p02-fig1.png', page: 2 }],
          warnings: scanned
            ? [{ kind: 'ocr_done', message: '1 página(s) lida(s) por OCR, com confiança média de 97%: confira o texto com a imagem da página', page: 3 }]
            : [{ kind: 'ocr_needed', message: 'A página 3 é uma imagem escaneada: o texto dela não foi extraído.', page: 3 }],
          ocr: scanned ? DEMO_OCR : null,
          removed_lines: ['Sistema de Pedidos · Documento de arquitetura · v3', 'Uso interno'],
          title: 'Arquitetura do Sistema de Pedidos',
          document_date: info.documentDate,
          sha256: info.sha256,
          pages: info.pages,
          stats: {},
        },
        audit: scanned ? { ...AUDIT, verdict: 'conferir', reason: null, ocr_pages: [3], unread_pages: [], pages: AUDIT.pages.map((page) => (page.page === 3 ? { page: 3, tokens: 180, coverage: 0.97 } : page)) } : AUDIT,
      };
    },
    async cancelConversion() {},
    async auditMarkdown(_session: string, markdown: string) {
      await wait(400);
      const fixed = !markdown.includes('2 segundos');
      return fixed ? { ...AUDIT, verdict: 'ok' as const, coverage: 0.981, invented_ratio: 0, invented_spans: [], invented_numbers: [], missing_spans: [] } : AUDIT;
    },
    async renderPage(_session: string, page: number) {
      await wait(180);
      return pageSvg(page);
    },
    async saveDocument(request: { title: string; folder: string; type: string; description: string; tags: string[]; documentDate: string | null }) {
      await wait(500);
      const path = `${request.folder ? `${request.folder}/` : ''}arquitetura-do-sistema-de-pedidos.md`;
      vault = summary([{ path, title: request.title, type: request.type, description: request.description, tags: request.tags, status: 'Rascunho', trust: 'Não verificado', freshness: '', sourceDate: request.documentDate, sha256: 'sha256:ab12' }]);
      return { conceptPath: path, written: [path], summary: vault };
    },
    async githubStatus() {
      await wait(200);
      return github;
    },
    async startDeviceLogin() {
      return { userCode: 'WDJB-MJHT', verificationUri: 'https://github.com/login/device', expiresIn: 900 };
    },
    async waitDeviceLogin() {
      await wait(2500);
      return connect();
    },
    async cancelDeviceLogin() {},
    async saveToken() {
      await wait(300);
      return connect();
    },
    async logout() {
      github = { ...github, connected: false, login: null };
      return github;
    },
    async connectRepository() {
      return connect();
    },
    async downloadVault() {
      for (const message of ['lendo a branch main', 'baixando o repositório', 'gravando 214 arquivos']) {
        emit({ scope: 'download', done: 0, total: 0, message });
        await wait(400);
      }
      emit({ scope: 'download', done: 1, total: 1, message: 'pronto' });
      connect();
      vault = summary();
      return vault;
    },
    async refreshWorkspace() {
      await wait(600);
      return { commit: 'f00d', updated: ['vault/processos/gestao-de-mudancas.md'], kept: [], conflicts: [], regenerated: true, proposalClosed: false };
    },
    async resolveConflict() {
      return github;
    },
    async publish(request: { title: string }) {
      for (const [done, message] of [
        [0, 'validando o vault'],
        [1, 'criando a branch e o commit'],
        [3, 'pronto'],
      ] as const) {
        emit({ scope: 'publish', done, total: 3, message });
        await wait(450);
      }
      const branch = `proposals/ana-souza/2026-12-12-${request.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
      if (github.workspace) {
        github = {
          ...github,
          workspace: { ...github.workspace, proposal: { branch, number: 42, url: 'https://github.com/empresa/vault-okf/pull/42', headCommit: 'c0ffee' }, changes: { added: [], modified: [], deleted: [] } },
        };
      }
      return { status: 'published' as const, url: 'https://github.com/empresa/vault-okf/pull/42', number: 42, branch, draft: true, draftFallback: false };
    },
    async listBranches(): Promise<BranchStatus[]> {
      await wait(400);
      const day = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
      return [
        { name: 'main', sha: 'a1', committedAt: day(0), author: 'joao', aheadBy: 0, behindBy: 0, pullRequest: null, category: 'default' },
        { name: 'proposals/ana-souza/2026-12-10-politica-de-backup', sha: 'b2', committedAt: day(2), author: 'ana-souza', aheadBy: 2, behindBy: 1, pullRequest: { number: 41, state: 'OPEN', isDraft: true, url: 'https://github.com/empresa/vault-okf/pull/41', title: 'Política de backup' }, category: 'open' },
        { name: 'proposals/carla/2026-12-01-chamados', sha: 'c3', committedAt: day(11), author: 'carla', aheadBy: 1, behindBy: 6, pullRequest: null, category: 'active' },
        { name: 'vault-novo-2', sha: 'd4', committedAt: day(64), author: 'bruno', aheadBy: 3, behindBy: 40, pullRequest: null, category: 'stale' },
        { name: 'proposals/ana-souza/2026-11-20-acesso', sha: 'e5', committedAt: day(22), author: 'ana-souza', aheadBy: 0, behindBy: 12, pullRequest: { number: 37, state: 'MERGED', isDraft: false, url: 'https://github.com/empresa/vault-okf/pull/37', title: 'Acesso privilegiado' }, category: 'merged' },
      ];
    },
    async deleteBranch() {
      await wait(300);
    },
    async openExternal(url: string) {
      window.open(url, '_blank', 'noopener');
    },
    async runDiagnostics() {
      await wait(700);
      const checks = [
        { name: 'App', ok: null, detail: 'OKFBro 0.1.0, Electron 45.7.0, darwin/arm64' },
        { name: 'Worker Python', ok: true, detail: 'worker 0.1.0, Python 3.12.8; basic: disponível, docling: não instalado' },
        { name: 'Proxy', ok: null, detail: 'https://api.github.com → PROXY proxy.empresa.local:8080' },
        { name: 'API do GitHub', ok: true, detail: 'HTTP 200 em 184 ms; 4987/5000 pedidos restantes nesta hora' },
        { name: 'Login', ok: github.connected, detail: github.connected ? 'conectado como @ana-souza' : 'sem login' },
        { name: 'Cofre de senhas', ok: true, detail: 'disponível para guardar o token' },
      ];
      return { checks, text: checks.map((check) => `[${check.ok === true ? 'ok' : check.ok === false ? 'falha' : 'info'}] ${check.name}: ${check.detail}`).join('\n') };
    },
  };
  return api as unknown as ClientApi;
}
