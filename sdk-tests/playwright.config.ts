import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '.env') });

// LOCAL_SITE=1 serves this repo from disk instead of GitHub Pages. Needed for the sdk-tests/fixtures
// pages (and any page) that are on a branch but not yet on main, which is what Pages serves.
const LOCAL_PORT = Number(process.env.LOCAL_PORT || 8089);
const LOCAL_SITE = process.env.LOCAL_SITE === '1';
// The SDK's global teardown writes the final summary report (the one CI uploads). Optional so the
// config still loads before the SDK is installed.
let globalTeardown: string | undefined;
try {
  globalTeardown = require.resolve('@acsbe/accessflow-sdk/dist/src/playwright/global-teardown');
} catch {
  globalTeardown = undefined;
}
const baseURL = LOCAL_SITE ? `http://localhost:${LOCAL_PORT}` : process.env.BASE_URL || 'https://adizimhi.github.io';

export default defineConfig({
  testDir: './tests',
  globalTeardown,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    navigationTimeout: 30_000,
    trace: 'off',
    // Optional: use a preinstalled Chromium instead of the one Playwright downloads
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: LOCAL_SITE
    ? {
        command: `python3 -m http.server ${LOCAL_PORT} --bind 127.0.0.1 --directory ..`,
        url: `${baseURL}/index.html`,
        reuseExistingServer: true,
      }
    : undefined,
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
