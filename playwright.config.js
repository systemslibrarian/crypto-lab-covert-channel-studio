import { defineConfig } from '@playwright/test';

/**
 * The browser gate.
 *
 * The browser gate serves the production Vite build, including the self-hosted
 * worker, Pyodide assets and Python-kit ZIP under the Pages project base.
 *
 * `retries: 0`, unlike the fleet's `retries: 1` in CI. The exhibit is a seeded,
 * fully offline simulation — nothing here is allowed to be flaky, and a retry
 * would convert the one failure mode this gate exists to catch (the page not
 * booting) into an intermittent green.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4606 --strictPort',
    url: 'http://127.0.0.1:4606/crypto-lab-covert-channel-studio/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4606',
    // index.html pins dark as the only theme; scan what visitors actually get.
    colorScheme: 'dark',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
