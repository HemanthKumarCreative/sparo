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
    const scripts = await page.evaluate(() => ({
      external: Array.from(document.scripts, script => script.src).filter(Boolean),
      inlineBytes: Array.from(document.scripts).reduce(
        (bytes, script) => bytes + new TextEncoder().encode(script.textContent).length, 0,
      ),
    }))
    assert.deepEqual(scripts.external, [], "The standalone welcome page should not download a framework bundle")
    assert.ok(scripts.inlineBytes > 0 && scripts.inlineBytes < 4096, "Keep the embedded controls under 4 KiB")
    checks.push({ device, path: "/welcome", scripts })
    const currentImage = page.locator(".preview-content:visible .preview-screen img")
    await currentImage.scrollIntoViewIfNeeded()
    await currentImage.evaluate(image => image.decode())
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: `${dir}/screenshots/after-${device}-marketing.png`, fullPage: true, animations: "disabled" })
    const previewImages = new Set()
    for (const button of await page.locator(".preview-controls button").all()) {
      await button.click()
      await page.waitForFunction(() => {
        const image = document.querySelector(".preview-content:not([hidden]) .preview-screen img")
        return image?.complete && image.naturalWidth > 0
      })
      await currentImage.evaluate(image => image.decode())
      previewImages.add(await currentImage.getAttribute("src"))
      assert.equal(await button.getAttribute("aria-pressed"), "true")
      assert.equal(await page.locator('.preview-controls [aria-pressed="true"]').count(), 1)
    }
    assert.equal(previewImages.size, 3)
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
    await selector.click()
    const choices = page.getByRole("listbox").getByRole("option")
    await choices.first().waitFor()
    const guides = (await choices.allTextContents()).slice(1) // First choice is automatic detection.
    assert.equal(guides.length, 12)
    let steps = 0
    for (const label of guides) {
      if (await selector.getAttribute("aria-expanded") !== "true") await selector.click()
      await page.getByRole("option", { name: label, exact: true }).click()
      assert.equal(await selector.innerText(), label)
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
