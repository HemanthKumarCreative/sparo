import { defineConfig } from "@playwright/test"

// Exercise the real HTTP client with Playwright intercepting a dedicated local origin.
const baseURL = "http://127.0.0.1:3189"
export default defineConfig({
  testDir: "./tests/integration",
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL,
    channel: process.env.SPARO_BROWSER === "edge" ? "msedge" : "chrome",
    viewport: { width: 360, height: 720 },
    serviceWorkers: "block",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "pnpm prepare:web && pnpm exec next dev --hostname 127.0.0.1 --port 3189",
    url: baseURL + "/app",
    env: { NEXT_PUBLIC_DEMO_MODE: "false", NEXT_PUBLIC_API_ORIGIN: baseURL, COSTRIDE_PUBLIC_MAP_PROVIDER: "disabled" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
