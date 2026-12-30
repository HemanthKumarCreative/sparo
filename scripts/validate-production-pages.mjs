import assert from "node:assert/strict"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium, devices } from "@playwright/test"

const baseURL = new URL(process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188").origin
const dir = "docs/ui-ux-redesign"
const channel = process.env.SPARO_BROWSER === "chromium" ? undefined : "chrome"
const browser = await chromium.launch({ channel })
const checks = []
await mkdir(`${dir}/screenshots`, { recursive: true })
await mkdir(`${dir}/evidence`, { recursive: true })

try {
  for (const [device, options] of [
    ["desktop", { viewport: { width: 1440, height: 900 } }],
    ["mobile", { ...devices["iPhone 13"], deviceScaleFactor: 1 }],
  ]) {
    const page = await browser.newPage({ ...options, baseURL, reducedMotion: "reduce" })
    const errors = []
    // Sample real browser Event Timing during the guided local interactions.
    // This small lab trace cannot establish field INP.
    await page.addInitScript(() => {
      if (!PerformanceObserver.supportedEntryTypes.includes("event")) return
      const times = new Map()
      window.sparoInteractionTimings = times
      new PerformanceObserver(batch => {
        for (const entry of batch.getEntries()) {
          if (!entry.interactionId) continue
          times.set(entry.interactionId, Math.max(times.get(entry.interactionId) ?? 0, entry.duration))
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: true })
    })
    const timings = async path => {
      const sample = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        if (!window.sparoInteractionTimings) return { available: false }
        const durations = [...window.sparoInteractionTimings.values()]
        return {
          available: true,
          durationThresholdMs: 16,
          reportedInteractions: durations.length,
          longestMs: durations.length ? Math.max(...durations) : null,
        }
      })
      checks.push({ device, path, eventTiming: sample })
    }
    page.on("pageerror", error => errors.push(error.message))
    page.on("response", response => {
      if (response.url().startsWith(baseURL) && response.status() >= 400)
        errors.push(`${response.status()} ${new URL(response.url()).pathname}`)
    })
    const check = async (path, title) => {
      const start = Date.now()
      const response = await page.goto(path)
      assert.equal(response?.status(), 200)
      await page.getByRole("heading", { name: title, exact: true }).waitFor()
      const headingReadyMs = Date.now() - start
      await page.evaluate(() => document.fonts.ready)
      const result = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth,
        brokenAnchors: Array.from(document.querySelectorAll('a[href^="#"]'))
          .map(link => link.hash).filter(hash => !document.getElementById(hash.substring(1))),
        containsDemoBadge: Boolean(document.querySelector(".demo-label")),
      }))
      assert.equal(result.overflow, false)
      assert.deepEqual(result.brokenAnchors, [])
      assert.equal(result.containsDemoBadge, false)
      checks.push({ device, path, title, headingReadyMs, ...result })
    }
    const capture = name => page.screenshot({ path: `${dir}/screenshots/production-${device}-${name}.png`, animations: "disabled" })
    const welcome = "Share a cab with people going your way."
    await check("/", device === "desktop" ? welcome : "Welcome to Savari")
    if (device === "desktop") {
      for (const key of ["invite", "pool", "request"]) {
        await check(`/?${key}=10000000-0000-4000-8000-000000000001`, "Welcome to Savari")
      }
    }
    await check("/app", "Welcome to Savari")
    await capture("sign-in")
    await check("/welcome", welcome)
    await capture("public")
    const scripts = await page.evaluate(() => ({
      external: Array.from(document.scripts, script => script.src).filter(Boolean),
      inlineBytes: Array.from(document.scripts).reduce(
        (bytes, script) => bytes + new TextEncoder().encode(script.textContent).length, 0,
      ),
    }))
    assert.deepEqual(scripts.external, [], "The standalone welcome page should not download a framework bundle")
    assert.ok(scripts.inlineBytes > 0 && scripts.inlineBytes < 10240, "Keep the embedded controls under 10 KiB")
    checks.push({ device, path: "/welcome", scripts })
    const previewImages = page.locator("#how-it-works .preview-screen img")
    assert.equal(await previewImages.count(), 3)
    assert.equal(await page.locator("#how-it-works button").count(), 0)
    for (const image of await previewImages.all()) {
      await image.scrollIntoViewIfNeeded()
      await image.evaluate(preview => preview.decode())
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: `${dir}/screenshots/after-${device}-marketing.png`, fullPage: true, animations: "disabled" })
    for (const item of await page.locator(".faq-list details").all()) {
      const summary = item.locator("summary")
      await summary.press("Enter")
      assert.equal(await item.locator("p").isVisible(), true)
      await summary.press("Space")
      assert.equal(await item.locator("p").isVisible(), false)
    }
    await timings("/welcome")
    assert.equal(await page.getByRole("button", { name: /Install Savari/ }).count(), 1)
    assert.equal(await page.getByRole("link", { name: "Install guide" }).count(), 0)
    assert.equal(await page.getByRole("navigation", { name: "Website navigation" }).getByRole("link", { name: "Install" }).getAttribute("href"), "#install")
    await capture("install")
    const redirected = await page.goto("/install")
    assert.equal(new URL(page.url()).pathname, "/app")
    assert.ok(redirected)
    await timings("/app")
    assert.deepEqual(errors, [])
    checks.push({ device, install: "in-place", errors })
    await page.close()
  }
  await writeFile(`${dir}/evidence/production-pages.json`, JSON.stringify({ chrome: browser.version(), checks }, null, 2) + "\n")
  console.log("Checked production entry points, previews, FAQs, anchors and guides on desktop and mobile.")
} finally {
  await browser.close()
}
