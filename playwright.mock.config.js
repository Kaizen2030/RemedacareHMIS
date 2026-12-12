// Tests against a fake Supabase (e2e/support/mockSupabase.js): every screen, desktop and phone, no real database.
const { defineConfig, devices } = require('@playwright/test')
module.exports = defineConfig({
  testDir: './e2e',
  testMatch: /.*\.mock\.spec\.js/,
  timeout: 60000,
  expect: { timeout: 8000 },
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:5191', viewport: { width: 1280, height: 800 }, screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'npx vite --port 5191 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5191', reuseExistingServer: false, timeout: 120000 },
})
