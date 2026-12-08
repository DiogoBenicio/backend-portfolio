import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost";
const isCI = !!process.env.CI;

export default defineConfig({
  // Um worker: o teste de NPS compara o total antes e depois e não pode correr com outro.
  workers: 1,
  fullyParallel: false,
  forbidOnly: isCI,
  // 1 retry no CI para a primeira consulta lenta da JVM; passar só no retry aparece como "flaky".
  retries: isCI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  outputDir: "test-results",
  use: {
    baseURL,
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "full", testDir: "tests/full" },
    // Somente leitura contra produção: ver tests/fixtures/readOnly.ts
    { name: "smoke", testDir: "tests/smoke", grep: /@smoke/ },
  ],
});
