import { expect, test, type Page } from "@playwright/test"
import { completeDemoOnboarding } from "./helpers"

const style = { version: 8, sources: {}, layers: [{ id: "base", type: "background" }] }

// Mirrors device-simulator extensions that swap stylesheets for inline copies.
const replaceStylesheets = (page: Page) => page.addInitScript(() => {
  const replaced = new Set<string>()
  const replace = async (link: HTMLLinkElement) => {
    if (replaced.has(link.href)) return
    replaced.add(link.href)
    const css = await (await fetch(link.href, { cache: "force-cache" })).text()
    const copy = document.createElement("style")
    copy.textContent = css
    link.replaceWith(copy)
  }
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        if (node instanceof HTMLLinkElement && node.rel === "stylesheet") void replace(node)
      }
    }
  }).observe(document, { childList: true, subtree: true })
})

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
})

test("the planner opens when an extension replaces its stylesheets", async ({ page }) => {
  await replaceStylesheets(page)
  await page.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({ json: style }))
  await completeDemoOnboarding(page, "/app")
  await expect(page.getByRole("button", { name: "Use map centre" })).toBeEnabled({ timeout: 20_000 })
  await expect(page.locator(".location-map")).toHaveCSS("overflow", "hidden")
})

test("a failed map can be retried", async ({ page }) => {
  let available = false
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    available ? route.fulfill({ json: style }) : route.abort())
  await completeDemoOnboarding(page, "/app")
  await expect(page.getByText("Map unavailable")).toBeVisible({ timeout: 20_000 })
  available = true
  await page.getByRole("button", { name: "Retry map" }).click()
  await expect(page.getByRole("button", { name: "Use map centre" })).toBeEnabled({ timeout: 20_000 })
})

test("missing graphics support keeps retry reachable beside a chosen stop", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type.startsWith("webgl")) return null
      return (getContext as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof getContext
  })
  await completeDemoOnboarding(page, "/app")
  await expect(page.getByText(/graphics support is off/)).toBeVisible({ timeout: 20_000 })
  await page.getByRole("combobox", { name: "Where do you want to go?" }).fill("MG Road")
  await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
  const confirm = page.getByRole("button", { name: "Confirm destination" })
  await expect(confirm).toBeEnabled()
  const notice = await page.locator(".map-failure").boundingBox()
  const details = await page.locator(".location-details-region").boundingBox()
  expect(notice!.y + notice!.height).toBeLessThanOrEqual(details!.y)
  await page.getByRole("button", { name: "Retry map" }).click()
  await expect(page.getByText(/graphics support is off/)).toBeVisible()
  await confirm.click()
  await expect(page.getByRole("button", { name: "Use current location" })).toBeVisible()
})
