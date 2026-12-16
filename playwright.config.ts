import { defineConfig } from "@playwright/test"

const browser = process.env.SPARO_BROWSER
const browserName = browser === "firefox" || browser === "webkit" ? browser : "chromium"

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3187",
    browserName,
    ...(browserName === "chromium" ? { channel: browser === "edge" ? "msedge" : "chrome" } : {}),
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev:e2e",
    url: "http://127.0.0.1:3187",
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "ignore",
    env: { NEXT_PUBLIC_DEMO_MODE: "true" },
    timeout: 120_000,
  },
})
