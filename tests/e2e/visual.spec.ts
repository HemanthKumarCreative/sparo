import { expect, test } from "@playwright/test"

test("public desktop hero", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || process.env.SPARO_BROWSER === "edge", "Baselines use desktop Chrome on Windows.")
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/welcome")
  await expect(page.getByRole("heading", { name: "Share a cab with people going your way." })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot("public-desktop.png", { animations: "disabled" })
})

test("mobile onboarding", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || process.env.SPARO_BROWSER === "edge", "Baselines use desktop Chrome on Windows.")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot("onboarding-mobile.png", { animations: "disabled" })
})
