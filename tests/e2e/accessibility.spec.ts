import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { completeDemoOnboarding, confirmDemoLocations } from "./helpers"

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
})

for (const [path, heading] of [
  ["/welcome", "Share a cab with people going your way."],
  ["/install", "Keep Sparo close."],
  ["/app", "Welcome to Sparo"],
  ["/share/LOCALDEMO12345678", "Shared trip progress"],
  ["/unavailable-route", "This page isn’t available."],
] as const) {
  test(`accessibility: ${path}`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole("heading", { name: heading })).toBeVisible()
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
    expect(results.violations).toEqual([])
  })
}

test("accessibility: signed-in rider navigation and profile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
  expect(results.violations).toEqual([])
  await page.getByRole("button", { name: "My rides" }).click()
  await expect(page.getByRole("heading", { name: "No active rides yet" })).toBeVisible()
  const rides = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
  expect(rides.violations).toEqual([])
})

test("accessibility: ride preferences and match review", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await confirmDemoLocations(page)
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("checkbox", { name: "Only phone-verified riders" })).toBeVisible()
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([])
  await page.getByRole("button", { name: "Continue", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Matching rides" })).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(tags).analyze()).violations).toEqual([])
})
