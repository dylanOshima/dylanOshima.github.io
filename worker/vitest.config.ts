import path from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// Wrangler's files are left out on purpose, so no local secret can reach the tests.
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            main: './src/index.ts',
            miniflare: {
              compatibilityDate: '2026-12-01',
              d1Databases: ['DB'],
              bindings: { TEST_MIGRATIONS: await readD1Migrations(path.join(import.meta.dirname, 'migrations')) },
            },
          })),
        ],
        test: { name: 'worker', include: ['test/**/*.test.ts'] },
      },
      // The owner's command runs in Node, against a real local database.
      { test: { name: 'command', include: ['test/**/*.test.mjs'], testTimeout: 30_000, hookTimeout: 30_000 } },
    ],
  },
});
