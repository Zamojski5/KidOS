import { defineConfig } from "@playwright/test";

const frontendPort = Number(process.env.E2E_FRONTEND_PORT ?? 13000);
const apiPort = Number(process.env.E2E_API_PORT ?? 18000);
const frontendURL =
  process.env.E2E_FRONTEND_URL ?? `http://127.0.0.1:${frontendPort}`;
const apiURL = process.env.E2E_API_URL ?? `http://127.0.0.1:${apiPort}/api/v1`;
const storageURL =
  process.env.E2E_STORAGE_URL ?? "http://127.0.0.1:19000/kidback";
const e2eSecret = process.env.E2E_SECRET ?? "e2e-local-secret";
const reuseExistingServer = process.env.E2E_REUSE_SERVER === "true";
const databaseURL =
  process.env.E2E_DATABASE_URL ??
  "postgresql+asyncpg://kidback:kidback@localhost:15432/kidback_e2e";

export default defineConfig({
  testDir: "./specs",
  testMatch: "**/*.e2e.ts",
  outputDir: "./test-results",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ["list"],
    ["junit", { outputFile: "./test-results/junit.xml" }],
    ["html", { outputFolder: "./playwright-report", open: "never" }],
  ],
  projects: [
    {
      name: "desktop",
      use: {
        viewport: { width: 1440, height: 1100 },
      },
    },
    {
      name: "tablet",
      grep: /@responsive/,
      use: {
        viewport: { width: 820, height: 1180 },
      },
    },
    {
      name: "mobile",
      grep: /@responsive/,
      use: {
        isMobile: true,
        viewport: { width: 390, height: 900 },
      },
    },
  ],
  use: {
    baseURL: frontendURL,
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer: [
    {
      command:
        "cd ../Kidback && uv run uvicorn main:app --host 127.0.0.1 --port " +
        apiPort +
        " --no-proxy-headers",
      url: `${apiURL}/health`,
      reuseExistingServer,
      timeout: 120_000,
      env: {
        DEBUG: "true",
        E2E_ENABLED: "true",
        E2E_SECRET: e2eSecret,
        DATABASE_URL: databaseURL,
        REDIS_URL: process.env.E2E_REDIS_URL ?? "redis://localhost:16379/2",
        STORAGE_ENDPOINT:
          process.env.E2E_STORAGE_ENDPOINT ?? "http://127.0.0.1:19000",
        STORAGE_ACCESS_KEY: process.env.E2E_STORAGE_ACCESS_KEY ?? "kidback",
        STORAGE_SECRET_KEY:
          process.env.E2E_STORAGE_SECRET_KEY ?? "kidback123",
        STORAGE_BUCKET: process.env.E2E_STORAGE_BUCKET ?? "kidback-e2e",
        STORAGE_REGION: process.env.E2E_STORAGE_REGION ?? "us-east-1",
        B2B_BILLING_ENFORCED: "false",
        JWT_SECRET_KEY:
          process.env.E2E_JWT_SECRET_KEY ??
          "e2e-jwt-secret-key-not-for-production",
        OTP_SECRET_KEY:
          process.env.E2E_OTP_SECRET_KEY ??
          "e2e-otp-secret-key-not-for-production",
        STRIPE_SECRET_KEY:
          process.env.E2E_STRIPE_SECRET_KEY ?? "sk_test_placeholder",
        STRIPE_PUBLISHABLE_KEY:
          process.env.E2E_STRIPE_PUBLISHABLE_KEY ?? "pk_test_placeholder",
        STRIPE_WEBHOOK_SECRET:
          process.env.E2E_STRIPE_WEBHOOK_SECRET ?? "whsec_placeholder",
        RESEND_API_KEY: process.env.E2E_RESEND_API_KEY ?? "re_dev_placeholder",
        AWS_EC2_METADATA_DISABLED: "true",
        CORS_ORIGINS: JSON.stringify([frontendURL, "http://localhost:13000"]),
        RATE_LIMIT_REGISTER_MAX: "1000",
        RATE_LIMIT_REGISTER_PER_CONTACT: "1000",
        RATE_LIMIT_LOGIN: "1000",
        RATE_LIMIT_LOGIN_PER_EMAIL: "1000",
        RATE_LIMIT_LOGIN_PER_IP: "1000",
        RATE_LIMIT_REFRESH: "1000",
      },
    },
    {
      command: `cd ../Kidfront && npm run start -- --hostname 127.0.0.1 --port ${frontendPort}`,
      url: frontendURL,
      reuseExistingServer,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: apiURL,
        NEXT_PUBLIC_STORAGE_URL: storageURL,
        NEXT_PUBLIC_E2E_ENABLED: "true",
        NEXT_PUBLIC_E2E_SECRET: e2eSecret,
      },
    },
  ],
});
