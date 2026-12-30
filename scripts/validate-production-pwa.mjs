import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { chromium } from "@playwright/test"
import sharp from "sharp"

const origin = new URL(process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188").origin
const profile = await mkdtemp(join(tmpdir(), "sparo-pwa-"))
let context
try {
  const channel = process.env.SPARO_BROWSER === "chromium" ? undefined : "chrome"
  context = await chromium.launchPersistentContext(profile, { channel, headless: true })
  const page = context.pages()[0] ?? await context.newPage()
  await page.goto(`${origin}/app`)
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 30_000 })
  const cdp = await context.newCDPSession(page)
  const manifestResult = await cdp.send("Page.getAppManifest")
  assert.equal(manifestResult.errors.filter((error) => error.critical).length, 0)
  const manifest = JSON.parse(manifestResult.data)
  assert.equal(manifest.id, "/")
  assert.equal(manifest.start_url, "/app")
  assert.equal(manifest.scope, "/")
  assert.equal(manifest.display, "standalone")
  const icons = []
  const checkIcon = async (src, size, purpose) => {
    const url = new URL(src, origin)
    assert.equal(url.origin, origin)
    const response = await context.request.get(url.href)
    assert.ok(response.ok(), `Could not load ${purpose} icon`)
    const image = await sharp(await response.body()).metadata()
    assert.equal(image.format, "png")
    assert.equal(image.width, size)
    assert.equal(image.height, size)
    icons.push({ path: url.pathname, purpose, width: image.width, height: image.height })
  }
  for (const [size, purpose] of [[192, "any"], [512, "any"], [512, "maskable"]]) {
    const icon = manifest.icons.find((item) => item.sizes === `${size}x${size}` && item.purpose === purpose)
    assert.ok(icon, `Missing ${size}px ${purpose} icon`)
    await checkIcon(icon.src, size, purpose)
  }
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")
  assert.ok(apple, "Missing Apple touch icon")
  await checkIcon(apple, 180, "apple-touch-icon")
  const installability = await cdp.send("Page.getInstallabilityErrors")
  assert.deepEqual(installability.installabilityErrors, [])
  assert.ok(manifest.related_applications?.some((app) => app.platform === "webapp" && app.url.endsWith("/manifest.webmanifest")))
  assert.ok(!manifest.prefer_related_applications)

  // The real prompt must be captured even when it fires before hydration.
  const capturedPrompts = []
  const probe = await context.newPage()
  await probe.addInitScript(() => {
    addEventListener("beforeinstallprompt", (event) => {
      setTimeout(() => { window.sparoPromptCaptured = event.defaultPrevented }, 0)
    })
  })
  for (const [path, width] of [["/", 1280], ["/", 390], ["/app", 390], ["/welcome", 1280]]) {
    await probe.setViewportSize({ width, height: 850 })
    await probe.goto(origin + path)
    await probe.mouse.click(2, 400)
    await probe.waitForFunction(() => window.sparoPromptCaptured !== undefined, null, { timeout: 30_000 })
    assert.equal(await probe.evaluate(() => window.sparoPromptCaptured), true, `Install prompt missed on ${path} at ${width}px`)
    capturedPrompts.push(`${path} @${width}px`)
  }
  await probe.close()
  const readCache = () => page.evaluate(async () => {
    const entries = []
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        const url = new URL(request.url)
        if (url.origin !== location.origin || url.search) throw new Error("Unexpected cache origin or query")
        entries.push(url.pathname)
      }
    }
    return entries.sort()
  })
  const cacheEntries = await readCache()
  const allowed = new Set(["/offline.html", "/icons/icon.svg", ...icons.map(({ path }) => path)])
  assert.ok(cacheEntries.includes("/offline.html"))
  assert.ok(cacheEntries.every((path) => allowed.has(path)), "Unexpected cached asset")
  await page.setViewportSize({ width: 320, height: 640 })
  await context.setOffline(true)
  await page.goto(`${origin}/share/LOCALDEMO12345678`)
  await page.getByRole("heading", { name: "Connection needed" }).waitFor()
  const retryPath = "/app?source=retry"
  await page.goto(origin + retryPath)
  await page.getByRole("heading", { name: "Connection needed" }).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(page.url(), origin + retryPath)
  await page.screenshot({ path: "docs/ui-ux-redesign/screenshots/production-mobile-offline.png" })
  await context.setOffline(false)
  await page.getByRole("button", { name: "Try again", exact: true }).click()
  await page.getByRole("heading", { name: "Welcome to Savari" }).waitFor()
  assert.equal(page.url(), origin + retryPath)
  assert.deepEqual(await readCache(), cacheEntries)
  // In this disposable browser profile, change the worker script URL to
  // exercise an actual update without changing any files in the app.
  const other = await context.newPage()
  await other.goto(origin + "/welcome")
  await other.getByRole("heading", { name: "Share a cab with people going your way." }).waitFor()
  const welcome = await context.newPage()
  await welcome.goto(origin + "/welcome")
  await welcome.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const publicStart = await welcome.evaluate(() => performance.timeOrigin)
  const untouched = await other.evaluate(() => performance.timeOrigin)
  const original = await page.evaluate(() => performance.timeOrigin)
  await page.setViewportSize({ width: 320, height: 480 })
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js?test=update", { scope: "/" })
  })
  const update = page.getByRole("button", { name: "Update and reload" })
  await update.waitFor({ timeout: 15000 })
  await other.getByRole("button", { name: "Update and reload" }).waitFor()
  await welcome.getByRole("button", { name: "Update and reload" }).waitFor()
  await welcome.getByRole("button", { name: "Later", exact: true }).press("Enter")
  await welcome.getByRole("complementary", { name: "Savari update" }).waitFor({ state: "hidden" })
  const later = other.getByRole("button", { name: "Later", exact: true })
  await later.press("Enter")
  await other.getByRole("complementary", { name: "Savari update" }).waitFor({ state: "hidden" })
  const banner = page.getByRole("complementary", { name: "Savari update" })
  const targets = await banner.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const { width, height, left, right, top, bottom } = button.getBoundingClientRect()
      return { width, height, top, inView: left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight }
    }),
  )
  assert.equal(targets.length, 2)
  assert.ok(targets.every(({ width, height, inView }) => width >= 44 && height >= 44 && inView))
  assert.equal(targets[0].top, targets[1].top, "Default-size update controls should share a row at 320px")
  await page.screenshot({ path: "docs/ui-ux-redesign/screenshots/production-mobile-update.png" })
  assert.equal(await page.evaluate(() => performance.timeOrigin), original)
  await Promise.all([page.waitForEvent("load"), update.click()])
  await page.getByRole("heading", { name: "Welcome to Savari" }).waitFor()
  assert.notEqual(await page.evaluate(() => performance.timeOrigin), original)
  assert.equal(page.url(), origin + retryPath)
  assert.equal(await other.evaluate(() => performance.timeOrigin), untouched)
  assert.equal(await welcome.evaluate(() => performance.timeOrigin), publicStart)
  await welcome.close()
  await other.close()
  assert.deepEqual(await readCache(), cacheEntries)
  const evidence = {
    browser: context.browser()?.version() ?? "unknown",
    manifest: { id: manifest.id, startUrl: manifest.start_url, scope: manifest.scope, display: manifest.display },
    icons,
    installabilityErrors: installability.installabilityErrors,
    capturedPrompts,
    cacheEntries,
    offlineNavigation: "offline fallback rendered",
    offlineRetry: { recovered: retryPath, viewportWidth: 320, cacheUnchanged: true },
    update: {
      offeredInBothTabs: true,
      standaloneWelcomeDismissed: true,
      keyboardDismissedInOtherTab: true,
      viewport: page.viewportSize(),
      targets,
      onlyInitiatingTabReloaded: true,
      preservedUrl: true,
    },
    physicalInstallation: "not tested",
  }
  await mkdir("docs/ui-ux-redesign/evidence", { recursive: true })
  await writeFile("docs/ui-ux-redesign/evidence/pwa-browser.json", JSON.stringify(evidence, null, 2) + "\n")
  console.log(JSON.stringify(evidence, null, 2))
} finally {
  await context?.close()
  if (dirname(resolve(profile)) === resolve(tmpdir()) && basename(profile).startsWith("sparo-pwa-"))
    await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
