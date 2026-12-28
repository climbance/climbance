import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  // not `.test.ts` or `.spec.ts`, which Vitest would run too
  testMatch: '*.browser.ts',
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${process.env.ENGINE_PORT}`,
    // the installed Chrome, so no browser is downloaded
    channel: 'chrome',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'uv run python ../tests/browser_engine.py dist',
    // sets ENGINE_PORT, so two checkouts can run at once
    wait: { stdout: /engine on port (?<engine_port>\d+)/ },
    // time to drop the run's database
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
})
