import { chooseOption } from "./helpers"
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

test("mobile onboarding and installation guide", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || process.env.SPARO_BROWSER === "edge", "Baselines use desktop Chrome on Windows.")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "Welcome to Sparo" })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot("onboarding-mobile.png", { animations: "disabled" })
  await page.goto("/install")
  await expect(page.getByLabel("Device and browser")).toContainText("Desktop")
  await chooseOption(page.getByLabel("Device and browser"), "iPhone · Safari")
  await page.getByRole("button", { name: "Next step" }).click()
  await expect(page.getByRole("heading", { name: "Open the Share menu" })).toBeInViewport()
  await page.evaluate(() => document.fonts.ready)
  const guideLink = page.getByLabel("Guide link")
  await expect(guideLink).toHaveValue(new RegExp("/install$"))
  // The origin varies by environment; keep the input layout in the snapshot.
  await page.addStyleTag({ content: "#guide-link { color: transparent !important; }" })
  await expect(page).toHaveScreenshot("install-mobile.png", { animations: "disabled" })
})
