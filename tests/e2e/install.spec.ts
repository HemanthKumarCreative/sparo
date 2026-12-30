import { expect, test, type Page } from "@playwright/test"
import { completeDemoOnboarding } from "./helpers"

type Outcome = "accepted" | "dismissed" | "installed-first" | "unavailable"
type BrowserSetup = {
  early?: Outcome
  installApi?: "accepted" | "AbortError"
  installed?: boolean
}

const android = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36"

// Runs in the page, so it must stay self-contained.
function prepareBrowser({ early, installApi, installed }: BrowserSetup) {
  const offer = (result: Outcome) => {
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
    document.documentElement.dataset.captured = String(event.defaultPrevented)
  }
  Object.assign(window, { offerInstall: offer })
  const stub = (name: string, value: unknown) => Object.defineProperty(navigator, name, { value, configurable: true })
  stub("install", installApi && (async () => {
    document.body.dataset.installApi = "yes"
    if (installApi !== "accepted") throw new DOMException("Cancelled", installApi)
    return {}
  }))
  stub("getInstalledRelatedApps", async () => (installed ? [{ platform: "webapp" }] : []))
  if (!early) return
  // Fire as soon as <body> exists, before any app code has run.
  new MutationObserver((_, observer) => {
    if (!document.body) return
    observer.disconnect()
    offer(early)
  }).observe(document, { childList: true, subtree: true })
}

const offerInstall = (page: Page, outcome: Outcome) =>
  page.evaluate((result) => (window as unknown as { offerInstall: (o: string) => void }).offerInstall(result), outcome)

const installButton = (page: Page) => page.getByRole("button", { name: "Install Savari", exact: true })
const installSheet = (page: Page) => page.getByRole("dialog")
const openWelcome = async (page: Page) => {
  await page.goto("/welcome")
  await expect(page.locator(".install-callout")).toHaveAttribute("data-install-bound", "1")
}
const openProfile = async (page: Page, path = "/app") => {
  await completeDemoOnboarding(page, path)
  await page.getByRole("button", { name: "Your profile" }).click()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(prepareBrowser, {})
})

test("marketing install stays on the page and uses the system prompt after a click", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openWelcome(page)
  await expect(page.getByRole("link", { name: "Install guide" })).toHaveCount(0)
  await expect(installButton(page)).toBeVisible()
  await offerInstall(page, "accepted")
  await expect(page.locator("body")).not.toHaveAttribute("data-prompted", "yes")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")
  await expect(page.getByRole("status")).toContainText("Savari is installing")
  await expect(installButton(page)).toBeHidden()
  await expect(page).toHaveURL(/\/welcome$/)
})

test("a prompt fired before the page loads is kept on every surface", async ({ page }) => {
  await page.addInitScript(prepareBrowser, { early: "accepted" as const })
  await openWelcome(page)
  await expect(page.locator("html")).toHaveAttribute("data-captured", "true")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")

  await page.setViewportSize({ width: 390, height: 844 })
  await openProfile(page, "/")
  await expect(page.locator("html")).toHaveAttribute("data-captured", "true")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")
  await expect(page.getByRole("region", { name: "Savari installation" })).toContainText("Savari is installing")
  await expect(installButton(page)).toHaveCount(0)
})

test("a dismissed prompt closes quietly and keeps the button", async ({ page }) => {
  await openWelcome(page)
  await offerInstall(page, "dismissed")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")
  await expect(installSheet(page)).toBeHidden()
  await expect(page.getByRole("status")).toHaveCount(0)
  await expect(installButton(page)).toBeVisible()
})

test("a failed prompt opens the short install sheet and a late prompt can be used there", async ({ page }) => {
  await openWelcome(page)
  await offerInstall(page, "unavailable")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("browser prompt is unavailable")
  await expect(installSheet(page).getByRole("heading")).toBeVisible()
  await expect(installSheet(page).getByRole("listitem").first()).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(installSheet(page)).toBeHidden()
  await expect(installButton(page)).toBeFocused()

  await installButton(page).click()
  await offerInstall(page, "accepted")
  await installSheet(page).getByRole("button", { name: "Install now" }).click()
  await expect(installSheet(page)).toBeHidden()
  await expect(page.getByRole("status")).toContainText("Savari is installing")
})

test("navigator.install is used when no prompt was offered", async ({ page }) => {
  await page.addInitScript(prepareBrowser, { installApi: "AbortError" as const })
  await openWelcome(page)
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-install-api", "yes")
  await expect(installSheet(page)).toBeHidden()
  await expect(installButton(page)).toBeVisible()
})

test("an existing install replaces the button", async ({ page }) => {
  await page.addInitScript(prepareBrowser, { installed: true, installApi: "accepted" as const })
  await openWelcome(page)
  await expect(page.getByRole("status")).toHaveText("Savari is installed on this device.")
  await expect(installButton(page)).toBeHidden()
  await page.getByRole("button", { name: "Open app" }).click()
  await expect(page.locator("body")).toHaveAttribute("data-install-api", "yes")

  await openProfile(page)
  await expect(page.getByText("Savari is installed on this device.")).toBeVisible()
  await expect(installButton(page)).toHaveCount(0)
})

test.describe("Chrome on Android", () => {
  test.use({ userAgent: android, viewport: { width: 390, height: 844 } })

  test("points to Install in the current menu", async ({ page }) => {
    await openWelcome(page)
    await installButton(page).click()
    await expect(installSheet(page)).toContainText("Install and create shortcut")
    await expect(installSheet(page).getByRole("link", { name: "Open in Chrome" })).toHaveCount(0)
  })
})

test.describe("other Android browsers", () => {
  test.use({ userAgent: `${android} EdgA/159.0.0.0`, viewport: { width: 360, height: 740 } })

  test("offer Chrome first and a shortcut second", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await openWelcome(page)
    await offerInstall(page, "accepted")
    await installButton(page).click()
    const chrome = installSheet(page).getByRole("link", { name: "Open in Chrome" })
    await expect(chrome).toBeFocused()
    await expect(chrome).toHaveAttribute("href", new RegExp(`^intent://${new URL(baseURL!).host}/app#Intent;.*package=com.android.chrome`))
    await installSheet(page).getByRole("button", { name: "Copy link" }).click()
    await expect(installSheet(page).getByRole("status")).toContainText("Link copied")
    await installSheet(page).getByRole("button", { name: "Add a shortcut instead" }).click()
    await expect(page.getByRole("status")).toContainText("shortcut was added")
  })

  test("show shortcut steps in the rider app without a prompt", async ({ page }) => {
    await openProfile(page)
    await installButton(page).click()
    await expect(installSheet(page).getByRole("link", { name: "Open in Chrome" })).toBeFocused()
    await installSheet(page).getByRole("button", { name: "Add a shortcut instead" }).click()
    await expect(installSheet(page).getByRole("heading", { name: "Add a Savari shortcut" })).toBeVisible()
    await expect(installSheet(page).getByRole("button", { name: "Close" })).toBeFocused()
  })
})

test("an iPhone user agent shows Safari steps without a device picker", async ({ browser }) => {
  const page = await browser.newPage({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
  })
  await openWelcome(page)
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

test("profile respects a dismissal and falls back when the prompt is unavailable", async ({ page }) => {
  await openProfile(page)
  await offerInstall(page, "dismissed")
  await installButton(page).click()
  await expect(page.locator("body")).toHaveAttribute("data-prompted", "yes")
  await expect(installSheet(page)).toBeHidden()
  await offerInstall(page, "unavailable")
  await installButton(page).click()
  await expect(page.getByRole("status").filter({ hasText: "browser prompt is unavailable" })).toBeVisible()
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
