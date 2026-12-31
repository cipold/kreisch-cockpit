import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  // The tests run in real time; a busy CI machine may need a second try.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://localhost:4173',
    actionTimeout: 5000,
    viewport: { width: 1280, height: 800 },
    // PLAYWRIGHT_CHROMIUM uses an installed browser instead of the one Playwright downloads.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM },
  },
  webServer: { command: 'npx vite build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
})
