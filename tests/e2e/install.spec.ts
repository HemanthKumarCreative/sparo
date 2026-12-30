import { expect, test, type Page } from "@playwright/test"
import { completeDemoOnboarding } from "./helpers"

async function offerInstall(page: Page, outcome: "accepted" | "dismissed" | "installed-first" | "unavailable") {
  await page.evaluate((result) => {
    const event = new Event("beforeinstallprompt", { cancelable: true })
    Object.assign(event, {
      prompt: async () => {
        document.body.dataset.prompted = "yes"
        if (result === "unavailable") throw new Error("Prompt unavailable")
        if (result === "installed-first") window.dispatchEvent(new Event("appinstalled"))
      },
      userChoice: Promise.resolve({ outcome: result === "dismissed" ? "dismissed" : "accepted" }),
    })
    window.dispatchEvent(event)
  }, outcome)
}

const installButton = (page: Page) => page.getByRole("button", { name: "Install Savari", exact: true })
const installSheet = (page: Page) => page.getByRole("dialog")

test("marketing install stays on the page and uses the system prompt after a click", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/welcome")
  await expect(page.getByRole("link", { name: "Install guide" })).toHaveCount(0)
  await expect(installButton(page)).toBeVisible()
  await offerInstall(page, "accepted")
  await expect(page.locator("body")).not.toHaveAttribute("data-prompted", "yes")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")
  await expect(page.getByRole("status")).toContainText("Installation was requested")
  await expect(page).toHaveURL(/\/welcome$/)
})

test("a dismissed or unavailable prompt opens the short install sheet", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/welcome")
  await offerInstall(page, "dismissed")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("Installation was dismissed")
  await expect(installSheet(page)).toBeVisible()
  await expect(installSheet(page).getByRole("heading")).toBeVisible()
  await expect(installSheet(page).getByRole("listitem")).toHaveCount(3)
  await page.keyboard.press("Escape")
  await expect(installSheet(page)).toBeHidden()
  await expect(installButton(page)).toBeFocused()
})

test("an iPhone user agent shows Safari steps without a device picker", async ({ browser }) => {
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  })
  await page.goto("/welcome")
  await installButton(page).click()
  await expect(installSheet(page).getByRole("heading", { name: "Add Savari to your Home Screen" })).toBeVisible()
  await expect(installSheet(page).getByText("Tap Share.", { exact: false })).toBeVisible()
  await expect(page.getByLabel("Device and browser")).toHaveCount(0)
  await page.close()
})

test("profile install uses the prompt and keeps Install Savari after Not now", async ({ page }) => {
  await completeDemoOnboarding(page, "/app")
  await offerInstall(page, "accepted")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(installButton(page)).toBeVisible()
  await expect(page.getByRole("link", { name: /install guide/i })).toHaveCount(0)
  await page.getByRole("button", { name: "Not now", exact: true }).click()
  await expect(page.getByRole("button", { name: "Not now", exact: true })).toHaveCount(0)
  await expect(installButton(page)).toBeVisible()
  await page.reload()
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
  await offerInstall(page, "accepted")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(installButton(page)).toBeVisible()
  await expect(page.getByRole("button", { name: "Not now", exact: true })).toHaveCount(0)
})

test("profile falls back to the short sheet when the prompt is unavailable", async ({ page }) => {
  await completeDemoOnboarding(page, "/app")
  await offerInstall(page, "unavailable")
  await page.getByRole("button", { name: "Your profile" }).click()
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("browser prompt is unavailable")
  await expect(installSheet(page)).toBeVisible()
  await installSheet(page).getByRole("button", { name: "Close" }).click()
  await expect(installSheet(page)).toBeHidden()
})

test("an emulated iOS standalone launch hides installation", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }))
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
  await expect(installButton(page)).toHaveCount(0)
})

test("the old install route redirects to the rider app", async ({ page }) => {
  await page.goto("/install")
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole("heading", { name: "Welcome to Savari" })).toBeVisible()
})
