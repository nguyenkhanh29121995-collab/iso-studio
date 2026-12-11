import { defineConfig, devices } from '@playwright/test';

/** Iso Studio end to end: the whole studio (gateway + both engines) as a person uses it.
 *  npm run e2e:studio — starts the studio on :8080 with a throw-away data folder unless one is running
 *  (STUDIO_URL to test another). The first sign-in uses the admin password the API engine writes. */
const BASE = process.env.STUDIO_URL ?? 'http://localhost:8080';
export default defineConfig({
  testDir: 'e2e-studio',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  globalSetup: './e2e-studio/setup.ts',
  webServer: process.env.STUDIO_URL ? undefined : {
    command: 'node ../../scripts/studio.mjs',
    url: BASE + '/healthz', reuseExistingServer: true, timeout: 120_000,
    env: { STUDIO_DATA_DIR: process.env.STUDIO_DATA_DIR ?? '.studio-data-e2e', GATEWAY_QUIET: '1' },
  },
  use: {
    baseURL: BASE, storageState: 'e2e-studio/.auth.json',
    launchOptions: { executablePath: process.env.ISODRAW_CHROMIUM, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
});
