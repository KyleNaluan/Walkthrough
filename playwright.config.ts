import {defineConfig, devices} from '@playwright/test';

// Runs the specs in e2e/ against the Vite client. The specs answer every
// /api request themselves, so no server or database is needed.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [{name: 'chromium', use: {...devices['Desktop Chrome']}}],
  webServer: {
    command: 'npm run dev -w client',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
});
