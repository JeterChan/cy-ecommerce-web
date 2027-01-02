import { defineConfig } from "@playwright/test";
import { E2E_DATABASE_URL } from "./e2e/e2e-db";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: "http://127.0.0.1:3100",
    headless: true,
    viewport: { width: 1280, height: 800 },
    screenshot: "only-on-failure",
    trace: "on-first-retry",
    video: "retain-on-failure",
  },
  webServer: {
    command: "npx next start -H 127.0.0.1 -p 3100",
    url: "http://127.0.0.1:3100/robots.txt",
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      ...process.env,
      DATABASE_URL: E2E_DATABASE_URL,
      OTEL_SDK_DISABLED: "true",
      RATE_LIMIT_MAX_OVERRIDE: "1000",
      ADMIN_SESSION_SECRET:
        process.env.ADMIN_SESSION_SECRET ||
        "e2e-only-test-session-secret-not-for-production-use-0123456789",
    },
  },
});
