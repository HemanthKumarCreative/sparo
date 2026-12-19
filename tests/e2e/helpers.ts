import { expect, type Locator, type Page } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { resolve } from "node:path"

export async function chooseOption(trigger: Locator, label: string) {
  await trigger.click()
  const option = trigger.page().getByRole("option", { name: label, exact: true })
  await option.click()
  await expect(option).toBeHidden()
}

export async function captureViewport(page: Page, name: string) {
  if (process.env.SPARO_CAPTURE !== "after") return
  const dir = resolve("docs/ui-ux-redesign/screenshots")
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: resolve(dir, `after-${name}.png`), animations: "disabled" })
}

export async function completeDemoOnboarding(page: Page, path = "/") {
  await page.goto(path)
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("textbox", { name: "Phone number, country code +91" }).fill("9876543210")
  await page.getByRole("button", { name: "Send code" }).click()
  await page.getByRole("textbox", { name: "SMS code" }).fill("000000")
  await page.getByRole("button", { name: "Verify" }).click()
  await page.getByRole("textbox", { name: "Display name" }).fill("Demo Rider")
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("button", { name: "Get started" }).click()
  await expect(page.getByRole("heading", { name: "Where do you want to go?" })).toBeVisible()
}

export async function confirmDemoLocations(page: Page, nameStops = false) {
  const destination = page.getByRole("combobox", { name: "Search destination" })
  await destination.fill("MG Road")
  await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
  if (nameStops) {
    await page.getByText("Add a short name for this stop").click()
    await page.getByLabel("Stop name (optional)").fill("Metro station, gate A")
  }
  await page.getByRole("button", { name: "Confirm destination" }).click()
  const pickup = page.getByRole("combobox", { name: "Search pickup" })
  await pickup.fill("Kempegowda")
  await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
  if (nameStops) {
    await page.getByText("Add a short name for this stop").click()
    await page.getByLabel("Stop name (optional)").fill("Airport, terminal 1")
  }
  await page.getByRole("button", { name: "Confirm pickup" }).click()
  await expect(page.getByRole("heading", { name: "Review your ride" })).toBeVisible()
}

export async function findDemoMatches(page: Page, nameStops = false) {
  await confirmDemoLocations(page, nameStops)
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Continue", exact: true }).click()
  await page.getByRole("button", { name: "Find matching rides" }).click()
  await expect(page.getByRole("heading", { name: "Matching rides" })).toBeVisible()
  await expect(page.getByRole("button", { name: "View details" })).toBeVisible()
}
