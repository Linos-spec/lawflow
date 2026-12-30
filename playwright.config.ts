import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.spec\.ts/,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3416",
    channel: process.env.TEST_CHROME ? "chrome" : undefined,
  },
  webServer: {
    command: "node .next/standalone/server.js",
    port: 3416,
    env: {
      DELIVERY_API_BASE_URL: "http://127.0.0.1:25317",
      PLATFORM_ADMIN_EMAILS: "workflow-operator@example.invalid",
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "25316",
      SMTP_SECURE: "false",
      SMTP_USER: "sender@example.invalid",
      SMTP_PASS: "local-only",
      EMAIL_FROM: "sender@example.invalid",
      ANTHROPIC_API_KEY: "",
      OPENAI_API_KEY: "",
      STRIPE_SECRET_KEY: "",
      PORT: "3416",
      HOSTNAME: "127.0.0.1",
      AUTH_TRUST_HOST: "true",
    },
  },
});
