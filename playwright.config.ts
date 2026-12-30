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
    env: { PORT: "3416", HOSTNAME: "127.0.0.1", AUTH_TRUST_HOST: "true" },
  },
});
