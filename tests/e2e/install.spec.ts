import { expect, test, type Page } from "@playwright/test"
import QRCode from "qrcode"
import sharp from "sharp"
import { expectTouchLayout } from "./screen-checks"
import { chooseOption, completeDemoOnboarding } from "./helpers"

// Only the browser events are simulated. The guide and app use their normal provider.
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

const installButton = (page: Page) => page.getByRole("button", { name: "Install app", exact: true })
const progress = (page: Page) => page.getByRole("progressbar", { name: "Installation steps" })

async function openGuide(page: Page) {
  await page.goto("/install")
  await expect(page.getByLabel("Device and browser")).toBeVisible()
  await expect(progress(page)).toBeVisible()
}

test("manual device guide, navigation, replay and local QR", async ({ page }) => {
  await page.goto("/install?ignored=not-in-qr#private-fragment")
  await expect(page.getByRole("heading", { name: "Keep Sparo close." })).toBeVisible()
  await expect(progress(page)).toBeVisible()
  await chooseOption(page.getByLabel("Device and browser"), "iPhone · Safari")
  await expect(page.getByRole("heading", { name: "Open Sparo in Safari" })).toBeVisible()
  await page.getByRole("button", { name: "Next step" }).click()
  await expect(page.getByRole("heading", { name: "Open the Share menu" })).toBeVisible()
  await page.getByRole("button", { name: "Previous" }).click()
  await page.getByText("View all steps").click()
  await expect(page.getByText("Tap Add", { exact: true })).toBeVisible()
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next step" }).click()
  await page.getByRole("button", { name: "Replay guide" }).click()
  await expect(page.getByRole("progressbar", { name: "Installation steps" })).toHaveAttribute("aria-valuenow", "1")
  await page.getByRole("button", { name: "Show QR code" }).click()
  const image = page.getByRole("img", { name: "QR code for the Sparo installation guide" })
  await expect(image).toBeVisible()
  const cleanUrl = new URL("/install", page.url()).href
  await expect(page.getByLabel("Guide link")).toHaveValue(cleanUrl)
  // Compare the actual rendered QR pixels with a QR for the clean URL. The
  // visible input alone cannot establish what the image encodes.
  const source = await image.getAttribute("src")
  expect(source).toMatch(/^data:image\/png;base64,/)
  const png = Buffer.from(source!.split(",")[1], "base64")
  const clean = await QRCode.toBuffer(cleanUrl, { width: 220, margin: 2, errorCorrectionLevel: "M" })
  const pixels = (data: Buffer) => sharp(data).ensureAlpha().raw().toBuffer()
  expect((await pixels(png)).equals(await pixels(clean))).toBe(true)
  await page.getByRole("button", { name: "Hide QR code" }).click()
  await expect(image).toHaveCount(0)
})

test("native prompt is used only after a click and dismissal keeps the guide", async ({ page, browserName }) => {
  await openGuide(page)
  if (browserName === "chromium") await expect(page.getByLabel("Device and browser")).toContainText("Desktop")
  await offerInstall(page, "dismissed")
  await expect(installButton(page)).toBeVisible()
  await expect(page.locator("body")).not.toHaveAttribute("data-prompted", "yes")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("Installation was dismissed")
  await expect(installButton(page)).toHaveCount(0)
  await expect(progress(page)).toBeVisible()
  await completeDemoOnboarding(page, "/app")
  await offerInstall(page, "accepted")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(page.getByRole("link", { name: /View install guide/ })).toBeVisible()
  await expect(installButton(page)).toHaveCount(0)
})

test("Not now keeps the contextual offer dismissed across reloads", async ({ page }) => {
  await completeDemoOnboarding(page, "/app")
  await offerInstall(page, "accepted")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(installButton(page)).toBeVisible()
  await page.getByRole("button", { name: "Not now", exact: true }).click()
  await expect(installButton(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole("heading", { name: "Where do you want to go?" })).toBeVisible()
  await offerInstall(page, "accepted")
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(page.getByRole("link", { name: /View install guide/ })).toBeVisible()
  await expect(installButton(page)).toHaveCount(0)
})

test("acceptance consumes the event without claiming installation", async ({ page }) => {
  await openGuide(page)
  await offerInstall(page, "accepted")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("Installation was requested")
  await expect(installButton(page)).toHaveCount(0)
  await expect(progress(page)).toBeVisible()
  await page.evaluate(() => { window.dispatchEvent(new Event("appinstalled")) })
  await expect(page.getByRole("status")).toContainText("reported that Sparo was installed")
  await expect(progress(page)).toHaveCount(0)
})

test("appinstalled wins over a late prompt outcome and later offers", async ({ page }) => {
  await openGuide(page)
  await offerInstall(page, "installed-first")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("reported that Sparo was installed")
  await offerInstall(page, "dismissed")
  await page.getByText("There’s no install option", { exact: true }).click()
  await expect(page.getByRole("status")).toContainText("reported that Sparo was installed")
  await expect(installButton(page)).toHaveCount(0)
  await expect(progress(page)).toHaveCount(0)
})

test("a failed browser prompt keeps manual steps and browser access", async ({ page }) => {
  await openGuide(page)
  await offerInstall(page, "unavailable")
  await installButton(page).click()
  await expect(page.getByRole("status")).toContainText("browser prompt is unavailable")
  await expect(installButton(page)).toHaveCount(0)
  await page.getByRole("button", { name: "Next step" }).click()
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "2")
  await page.getByRole("link", { name: "Continue in browser", exact: true }).click()
  await expect(page).toHaveURL(/\/app$/)
})

test("an emulated iOS standalone launch opens the workspace and suppresses installation", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }))
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Welcome to Sparo" })).toBeVisible()
  await page.goto("/install")
  await expect(page.getByRole("status")).toContainText("running as an installed app")
  await expect(installButton(page)).toHaveCount(0)
  await expect(progress(page)).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Open Sparo", exact: true })).toHaveAttribute("href", "/app")
})

test("a keyboard user can resume the selected tutorial and switch devices", async ({ page }) => {
  await openGuide(page)
  const device = page.getByLabel("Device and browser")
  await device.press("Enter")
  await expect(page.getByRole("option", { name: /Auto/ })).toBeFocused()
  await page.keyboard.press("i")
  await expect(page.getByRole("option", { name: "iPhone · Safari" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(device).toBeFocused()
  await page.getByRole("button", { name: "Next step" }).press("Enter")
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "2")
  await page.reload()
  await expect(device).toHaveText("iPhone · Safari")
  await expect(page.getByRole("heading", { name: "Open the Share menu" })).toBeVisible()
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "2")
  await page.getByRole("button", { name: "Previous" }).press("Space")
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "1")
  await page.getByRole("button", { name: "Next step" }).press("Enter")
  await device.press("Space")
  await expect(page.getByRole("option", { name: "iPhone · Safari" })).toBeFocused()
  await page.keyboard.press("Home")
  await expect(page.getByRole("option", { name: /Auto/ })).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("option", { name: "Android · Chrome" })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "1")
  await expect(page.getByRole("heading", { name: "Open Sparo in Chrome" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled()
})

test("a horizontal swipe moves one step and vertical scrolling leaves the guide alone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await openGuide(page)
  await chooseOption(page.getByLabel("Device and browser"), "iPhone · Safari")
  const illustration = page.locator(".guide-visual")
  await expect(illustration).toBeVisible()
  // Exercise the touch handler in desktop browsers without relying on native touch hardware.
  const swipe = (dx: number, dy: number) => illustration.evaluate((node, delta) => {
    const start = { clientX: 150, clientY: 150 }
    const end = { clientX: start.clientX + delta.dx, clientY: start.clientY + delta.dy }
    node.dispatchEvent(Object.assign(new Event("touchstart", { bubbles: true }), { touches: [start] }))
    node.dispatchEvent(Object.assign(new Event("touchend", { bubbles: true }), { changedTouches: [end] }))
  }, { dx, dy })
  await swipe(-100, 0)
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "2")
  await swipe(-90, 120)
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "2")
  await swipe(100, 0)
  await expect(progress(page)).toHaveAttribute("aria-valuenow", "1")
})

test("install skip link and long device choices stay usable on a short phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openGuide(page)
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to main content" })
  await expect(skip).toBeFocused()
  await skip.press("Enter")
  await expect(page.getByRole("main")).toBeFocused()
  const device = page.getByRole("combobox", { name: "Device and browser" })
  await device.click()
  const label = "iPhone or iPad · Other browser"
  const option = page.getByRole("option", { name: label })
  await expect(option).toBeVisible()
  await expectTouchLayout(page, "open guide menu")
  await option.click()
  await expect(device).toHaveText(label)
  await expect(device).toBeFocused()
  const text = device.locator('[data-slot="select-value"]')
  await expect(text).toBeVisible()
  expect(await text.evaluate(el =>
    el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
  )).toBe(true)
})
