import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 1,
  use: {
    baseURL: 'http://localhost:3000',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
  webServer: {
    command: 'bun run dev',
    url: 'http://localhost:3000/',
    env: { SITE_CONFIG_DATA_SOURCE: 'fixture' },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

