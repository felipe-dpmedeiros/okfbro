import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@okfbro\/okf-core\/node$/, replacement: fromRoot('./packages/okf-core/src/node.ts') },
      { find: /^@okfbro\/okf-core$/, replacement: fromRoot('./packages/okf-core/src/index.ts') },
      { find: /^@okfbro\/github$/, replacement: fromRoot('./packages/github/src/index.ts') },
      { find: /^@okfbro\/worker-client$/, replacement: fromRoot('./packages/worker-client/src/index.ts') },
    ],
  },
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/*/test/**/*.test.ts'],
  },
});
