import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';

const repo = resolve(__dirname, '../..');

/** Os pacotes do monorepo entram pelo código-fonte: o app não depende de `dist/`. */
const alias = [
  { find: /^@okfbro\/okf-core\/node$/, replacement: resolve(repo, 'packages/okf-core/src/node.ts') },
  { find: /^@okfbro\/okf-core$/, replacement: resolve(repo, 'packages/okf-core/src/index.ts') },
  { find: /^@okfbro\/github$/, replacement: resolve(repo, 'packages/github/src/index.ts') },
  { find: /^@okfbro\/worker-client$/, replacement: resolve(repo, 'packages/worker-client/src/index.ts') },
];

/** CSP da janela. Em desenvolvimento o Vite precisa de script inline (React Refresh) e de WebSocket (HMR). */
function contentSecurityPolicy(): Plugin {
  let dev = false;
  return {
    name: 'okfbro-csp',
    configResolved(config) {
      dev = config.command === 'serve';
    },
    transformIndexHtml(html) {
      const policy = [
        "default-src 'self'",
        dev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        dev ? "connect-src 'self' ws: http://localhost:*" : "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-src 'none'",
      ].join('; ');
      return html.replace('%OKFBRO_CSP%', policy);
    },
  };
}

export default defineConfig({
  main: { resolve: { alias } },
  preload: { resolve: { alias } },
  renderer: {
    resolve: { alias },
    plugins: [react(), contentSecurityPolicy()],
    server: { port: 5199, strictPort: true },
    build: { minify: true },
  },
});
