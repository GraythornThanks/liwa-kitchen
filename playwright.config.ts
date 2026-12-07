import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const LOCAL_CACHED_CHROME =
  '/home/Graythorn/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome'

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    trace: 'retain-on-failure',
    ...(existsSync(LOCAL_CACHED_CHROME)
      ? { launchOptions: { executablePath: LOCAL_CACHED_CHROME } }
      : {}),
  },
  webServer: {
    command: 'pnpm preview --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
})
