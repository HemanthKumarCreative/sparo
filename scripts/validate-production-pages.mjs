import assert from "node:assert/strict"
import { mkdir, writeFile } from "node:fs/promises"
import { chromium, devices } from "@playwright/test"

const baseURL = new URL(process.env.SPARO_ORIGIN ?? "http://127.0.0.1:3188").origin
const dir = "docs/ui-ux-redesign"
const browser = await chromium.launch({ channel: "chrome" })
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
    await check("/", device === "desktop" ? welcome : "Welcome to Sparo")
    if (device === "desktop") {
      for (const key of ["invite", "pool", "request"]) {
        await check(`/?${key}=10000000-0000-4000-8000-000000000001`, "Welcome to Sparo")
      }
    }
    await check("/app", "Welcome to Sparo")
    await capture("sign-in")
    await check("/welcome", welcome)
    await capture("public")
    const firstPreview = page.locator(".preview-screen img")
    await firstPreview.scrollIntoViewIfNeeded()
    await firstPreview.evaluate(image => image.decode())
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: `${dir}/screenshots/after-${device}-marketing.png`, fullPage: true, animations: "disabled" })
    for (const button of await page.locator(".preview-controls button").all()) {
      await button.click()
      await page.locator(".preview-screen img").evaluate(image => image.decode())
      assert.equal(await button.getAttribute("aria-pressed"), "true")
    }
    for (const item of await page.locator(".faq-list details").all()) {
      const summary = item.locator("summary")
      await summary.press("Enter")
      assert.equal(await item.locator("p").isVisible(), true)
      await summary.press("Space")
      assert.equal(await item.locator("p").isVisible(), false)
    }
    await timings("/welcome")
    await check("/install", "Keep Sparo close.")
    await page.getByRole("progressbar").waitFor()
    await capture("install")
    const selector = page.getByLabel("Device and browser")
    const guides = await selector.locator("option").evaluateAll(list => list.map(opt => opt.value).filter(value => value !== "auto"))
    let steps = 0
    for (const id of guides) {
      await selector.selectOption(id)
      await page.waitForFunction(id => document.querySelector("#guide-device")?.value === id, id)
      const progress = page.getByRole("progressbar")
      const count = Number(await progress.getAttribute("aria-valuemax"))
      assert.ok(count >= 3)
      for (let step = 1; step <= count; step++) {
        assert.equal(Number(await progress.getAttribute("aria-valuenow")), step)
        assert.ok(await page.locator(".guide-step h3").innerText())
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        if (step !== count) await page.getByRole("button", { name: "Next step" }).click()
        steps++
      }
      await page.getByRole("button", { name: "Replay guide" }).click()
    }
    await timings("/install")
    assert.deepEqual(errors, [])
    checks.push({ device, guides: guides.length, steps, errors })
    await page.close()
  }
  await writeFile(`${dir}/evidence/production-pages.json`, JSON.stringify({ chrome: browser.version(), checks }, null, 2) + "\n")
  console.log("Checked production entry points, previews, FAQs, anchors and guides on desktop and mobile.")
} finally {
  await browser.close()
}
