import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4100',
    channel: 'msedge',
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'pnpm --filter @dakiya/api exec tsx ../../tests/e2e/test-server.ts',
    url: 'http://127.0.0.1:4100/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
