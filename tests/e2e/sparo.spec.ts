import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"
import { expect, test, type Page } from "@playwright/test"
import { captureViewport, completeDemoOnboarding } from "./helpers"

const screenshotDir = resolve("docs/ui-ux-redesign/screenshots")
const capture = async (page: Page, name: string) => {
  const phase = process.env.SPARO_CAPTURE
  if (phase !== "before" && phase !== "after") return
  await page.screenshot({
    path: resolve(screenshotDir, `${phase}-${name}.png`),
    fullPage: true,
    animations: "disabled",
  })
}

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true })
})

test("renders desktop, tablet, and phone entry points", async ({ browser }) => {
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  })
  await desktop.goto("/")
  await expect(
    desktop.getByRole("heading", { name: "Share a cab with people going your way." }),
  ).toBeVisible()
  await capture(desktop, "desktop-marketing")
  await desktop.close()

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  })
  await mobile.goto("/")
  await expect(
    mobile.getByRole("heading", { name: "Welcome to Savari" }),
  ).toBeVisible()
  await capture(mobile, "mobile-onboarding")
  await mobile.close()

  const tablet = await browser.newPage({
    viewport: { width: 768, height: 1024 },
    reducedMotion: "reduce",
  })
  await tablet.goto("/")
  await expect(
    tablet.getByRole("heading", { name: "Welcome to Savari" }),
  ).toBeVisible()
  await capture(tablet, "tablet-onboarding")
  await tablet.close()
})

test("a demo rider can complete onboarding and reach rides and profile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
  await expect(page.getByText("Loading map. Place search is available.")).toBeHidden({ timeout: 20_000 })
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toHaveCount(0)
  await capture(page, "mobile-plan")

  await page.getByRole("button", { name: "My rides" }).click()
  await expect(
    page.getByRole("heading", { name: "No active rides yet" }),
  ).toBeVisible()
  await expect(page.getByRole("region", { name: "Scheduled trips" })).toBeHidden()
  await capture(page, "mobile-rides")

  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(
    page.getByRole("heading", { name: "Personal details" }),
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Install Savari" })).toBeVisible()
  await capture(page, "mobile-profile")
  const name = page.getByRole("textbox", { name: "Display name" })
  await name.fill("Edited Rider")
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await page.getByRole("button", { name: "Keep editing" }).click()
  await expect(name).toHaveValue("Edited Rider")
  await page.getByRole("button", { name: "Save profile" }).click()
  await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
})

test("the family share route stays read-only and hides exact trip data", async ({
  page,
}) => {
  await page.goto("/share/LOCALDEMO12345678")
  await expect(
    page.getByRole("heading", { name: "Shared trip progress" }),
  ).toBeVisible()
  await expect(
    page.getByText(/No chat, payments or other riders' exact locations appear/),
  ).toBeVisible()
  await captureViewport(page, "family-share")
})

test("the public journey shows all three demo steps", async ({ page }) => {
  await page.goto("/welcome")
  const journey = page.locator("#how-it-works")
  await expect(journey.getByRole("heading", { name: "Set your route" })).toBeVisible()
  await expect(journey.getByRole("heading", { name: "Review matches" })).toBeVisible()
  await expect(journey.getByRole("heading", { name: "Coordinate together" })).toBeVisible()
  await expect(journey.getByRole("img", { name: /route planner and destination map/ })).toBeVisible()
  await expect(journey.getByRole("img", { name: /compatible ride and its available seats/ })).toBeVisible()
  await expect(journey.getByRole("img", { name: /created ride and its coordination tabs/ })).toBeVisible()
  await expect(journey.getByRole("button")).toHaveCount(0)
  await expect(journey.locator(".preview-icon svg")).toHaveCount(3)
})

test("the public trust section shows all three points", async ({ page }) => {
  await page.goto("/welcome")
  const trust = page.locator("#trust")
  await expect(trust.getByRole("heading", { name: "You control what you share." })).toBeVisible()
  await expect(trust.getByRole("heading", { name: "Private by default" })).toBeVisible()
  await expect(trust.getByRole("heading", { name: "Clear about matches" })).toBeVisible()
  await expect(trust.getByRole("heading", { name: "Riders arrange the cab" })).toBeVisible()
  await expect(trust.getByRole("button")).toHaveCount(0)
  await expect(trust.locator(".trust-icon svg")).toHaveCount(3)
})

test("the public installation callout offers only Install Savari", async ({ page }) => {
  await page.goto("/welcome")
  const install = page.locator(".install-callout")
  await expect(install.getByRole("heading", { name: "Add Savari to your home screen." })).toBeVisible()
  await expect(install.getByRole("button", { name: /Install Savari/ })).toBeVisible()
  await expect(page.getByRole("link", { name: "Install guide" })).toHaveCount(0)
  await page.getByRole("navigation", { name: "Website navigation" }).getByRole("link", { name: "Install" }).click()
  await expect(page).toHaveURL(/#install$/)
  await expect(install).toBeInViewport()
  await expect(install.getByRole("link", { name: "Open Savari" })).toHaveCount(0)
})

test("an unknown route offers a working way back to Savari", async ({ page }) => {
  const response = await page.goto("/unavailable-route")
  expect(response?.status()).toBe(404)
  await expect(page.getByRole("heading", { name: "This page isn’t available." })).toBeVisible()
  await page.getByRole("link", { name: "Go to home" }).click()
  await expect(page.getByRole("heading", { name: "Share a cab with people going your way." })).toBeVisible()
})

test("desktop ride links open the rider workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/?invite=10000000-0000-4000-8000-000000000001")
  // The development server compiles the workspace separately from marketing.
  await expect(page.getByText("Opening Savari…", { exact: true })).toBeHidden({ timeout: 15_000 })
  await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
})

test("captures the installation callout and desktop workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/welcome")
  await expect(page.getByRole("button", { name: /Install Savari/ })).toBeVisible()
  await captureViewport(page, "desktop-install")
  await completeDemoOnboarding(page, "/app")
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
  await expect(page.getByText("Loading map. Place search is available.")).toBeHidden({ timeout: 20_000 })
  await captureViewport(page, "desktop-plan")
})
