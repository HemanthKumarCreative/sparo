import { auditScreen } from "./screen-checks"
import { expect, test } from "@playwright/test"
import { captureViewport, completeDemoOnboarding, confirmDemoLocations } from "./helpers"

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  test.setTimeout(60_000)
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
    await auditScreen(page, path)
  })
}

test("accessibility: signed-in rider navigation and profile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await auditScreen(page, "destination search")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible()
  await auditScreen(page, "profile")
  await page.setViewportSize({ width: 320, height: 640 })
  const trust = page.locator("summary").filter({ hasText: "Trust summary" })
  await trust.press("Enter")
  await expect(trust).toBeInViewport({ ratio: .99 })
  await expect(page.getByText("Established rider")).toBeInViewport({ ratio: .99 })
  await expect(page.getByRole("button", { name: "Refresh trust" })).toBeInViewport({ ratio: .99 })
  await auditScreen(page, "trust summary")
  await captureViewport(page, "trust-320")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole("button", { name: "My rides" }).click()
  await expect(page.getByRole("heading", { name: "No active rides yet" })).toBeVisible()
  await auditScreen(page, "empty rides")
})

test("accessibility: ride preferences and match review", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await confirmDemoLocations(page)
  for (const step of ["departure", "seats", "luggage"]) {
    await auditScreen(page, step)
    await page.getByRole("button", { name: "Continue", exact: true }).click()
  }
  const unavailable = page.locator("summary").filter({ hasText: "Unavailable preferences" })
  await expect(page.getByRole("radio", { name: /Anyone/ })).toBeChecked()
  await expect(page.getByText("Men-only matching is unavailable.")).toBeHidden()
  await unavailable.press("Enter")
  await expect(page.getByText("Men-only matching is unavailable.")).toBeVisible()
  await expect(page.getByText(/Filtering by verified phone/)).toBeVisible()
  await auditScreen(page, "preferences")
  await unavailable.press("Enter")
  await page.getByRole("button", { name: "Find matching rides" }).click()
  await expect(page.getByRole("heading", { name: "Matching rides" })).toBeVisible()
  await auditScreen(page, "match review")
})
