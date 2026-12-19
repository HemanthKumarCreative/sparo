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
    mobile.getByRole("heading", { name: "Welcome to Sparo" }),
  ).toBeVisible()
  await capture(mobile, "mobile-onboarding")
  await mobile.close()

  const tablet = await browser.newPage({
    viewport: { width: 768, height: 1024 },
    reducedMotion: "reduce",
  })
  await tablet.goto("/")
  await expect(
    tablet.getByRole("heading", { name: "Welcome to Sparo" }),
  ).toBeVisible()
  await capture(tablet, "tablet-onboarding")
  await tablet.close()
})

test("a demo rider can complete onboarding and reach rides and profile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await completeDemoOnboarding(page)
  await expect(page.getByRole("combobox", { name: "Search destination" })).toBeVisible()
  await expect(page.getByText("Loading map. Place search is available.")).toBeHidden({ timeout: 20_000 })
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible()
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
  await expect(page.getByRole("link", { name: /View install guide/ })).toBeVisible()
  await capture(page, "mobile-profile")
  const name = page.getByRole("textbox", { name: "Display name" })
  await name.fill("Edited Rider")
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await page.getByRole("button", { name: "Keep editing" }).click()
  await expect(name).toHaveValue("Edited Rider")
  await page.getByRole("button", { name: "Save profile" }).click()
  await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Welcome to Sparo" })).toBeVisible()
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

test("the public walkthrough switches between real demo previews", async ({ page }) => {
  await page.goto("/welcome")
  const icon = page.locator(".preview-content:visible .preview-icon svg")
  await expect(page.locator(".preview-content:visible")).toHaveCount(1)
  await expect(icon).toBeVisible()
  const firstIcon = await icon.innerHTML()
  await expect(page.getByRole("img", { name: /route planner and destination map/ })).toBeVisible()
  await page.getByRole("button", { name: "Review matches" }).click()
  await expect(page.getByRole("button", { name: "Review matches" })).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator(".preview-content:visible")).toHaveCount(1)
  await expect(page.getByRole("img", { name: /compatible ride and its available seats/ })).toBeVisible()
  const secondIcon = await icon.innerHTML()
  expect(secondIcon).not.toEqual(firstIcon)
  await page.getByRole("button", { name: "Coordinate together" }).click()
  await expect(page.getByRole("button", { name: "Review matches" })).toHaveAttribute("aria-pressed", "false")
  await expect(page.locator(".preview-content:visible")).toHaveCount(1)
  await expect(page.getByRole("img", { name: /created ride and its coordination tabs/ })).toBeVisible()
  await expect(icon).toBeVisible()
  expect(new Set([firstIcon, secondIcon, await icon.innerHTML()]).size).toBe(3)
})

test("an unknown route offers a working way back to Sparo", async ({ page }) => {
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
  await expect(page.getByText("Opening Sparo…", { exact: true })).toBeHidden({ timeout: 15_000 })
  await expect(page.getByRole("heading", { name: "Welcome to Sparo" })).toBeVisible()
})

test("captures the installation guide and desktop workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/install")
  await expect(page.getByRole("heading", { name: "Keep Sparo close." })).toBeVisible()
  await expect(page.getByRole("progressbar", { name: "Installation steps" })).toBeVisible()
  await expect(page.getByLabel("Guide link")).toHaveValue(/\/install$/)
  await captureViewport(page, "desktop-install")
  await completeDemoOnboarding(page, "/app")
  await expect(page.getByRole("combobox", { name: "Search destination" })).toBeVisible()
  await expect(page.getByText("Loading map. Place search is available.")).toBeHidden({ timeout: 20_000 })
  await captureViewport(page, "desktop-plan")
})
