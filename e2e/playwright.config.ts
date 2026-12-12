import { defineConfig } from '@playwright/test'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.e2e' })

/**
 * E2E against the full local stack (`docker compose up --build` in this repo): the real backend, Keycloak
 * and Mailpit, nothing simulated. API only, no browser. See LEEME.md.
 */
export default defineConfig({
  testDir: './tests',
  outputDir: 'e2e-results/artifacts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // The notice runs of one test send e-mails other tests could count: one test at a time
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'e2e-report' }],
    ['junit', { outputFile: 'e2e-results/junit.xml' }],
  ],
  use: { extraHTTPHeaders: { Accept: 'application/json' } },
})
