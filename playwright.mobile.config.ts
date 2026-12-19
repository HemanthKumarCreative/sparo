import { defineConfig, devices } from "@playwright/test"

// Test the running optimized build, with its API origin set to the local fixture.
export default defineConfig({
  testDir: "./tests/mobile",
  workers: 1,
  reporter: "list",
  timeout: 150_000,
  expect: { timeout: 15_000 },
  use: {
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    baseURL: "http://127.0.0.1:3188",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
  },
})
