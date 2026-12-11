import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const CHROME_CANDIDATES = [
  '/home/Graythorn/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  '/usr/bin/chromium',
]
const LOCAL_CACHED_CHROME = CHROME_CANDIDATES.find(p => existsSync(p))

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    trace: 'retain-on-failure',
    ...(LOCAL_CACHED_CHROME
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
