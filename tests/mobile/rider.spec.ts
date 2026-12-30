import { test, expect, type Locator, type Page } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import { handleDemoRequest } from "../../src/lib/demo/handlers"
import { demoStore } from "../../src/lib/demo/store"
import { chooseOption } from "../e2e/helpers"

const report = process.env.SPARO_REPORT_DIR ?? "docs/ui-ux-redesign/evidence"
const rate = 4
const samples: object[] = []
const errors: string[] = []

test.beforeEach(async ({ page, context }) => {
  demoStore.reset()
  errors.length = 0
  const cdp = await context.newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate })
  page.on("pageerror", error => errors.push(error.message))
  await page.routeWebSocket("**/socket.io/**", () => {})
  await page.route("**/api/**", async route => {
    const request = route.request()
    const url = new URL(request.url())
    // No OTP, ride, payment or account request can leave the test.
    if (url.origin !== "http://127.0.0.1:3189") {
      errors.push("Build needs the local fixture origin")
      return route.abort()
    }
    const json = await handleDemoRequest(url.pathname.slice(5), {
      method: request.method(), body: request.postDataJSON(),
    })
    return json === undefined ? route.fulfill({ status: 204 }) : route.fulfill({ json })
  })
  // Keep the real map module, canvas and controls. Avoid remote tile variance.
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({
    json: { version: 8, sources: {}, layers: [{ id: "base", type: "background" }] },
  }))
  await page.addInitScript(() => {
    const interactions = new Map<number, number>()
    const tasks: number[] = []
    const observer = new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        const id = (e as PerformanceEventTiming).interactionId
        if (id) interactions.set(id, Math.max(interactions.get(id) ?? 0, e.duration))
        if (e.entryType === "longtask") tasks.push(Math.round(e.duration))
      }
    })
    observer.observe({ type: "event", durationThreshold: 16, buffered: true })
    observer.observe({ type: "longtask", buffered: true })
    let prior = 0
    Object.assign(window, { sampleMobile: () => {
      const result = {
        interactions: interactions.size,
        longestEventMs: interactions.size ? Math.max(...interactions.values()) : null,
        longTasks: tasks.length,
        longestTaskMs: tasks.length ? Math.max(...tasks) : null,
        scriptsLoaded: performance.getEntriesByType("resource")
          .filter(e => (e as PerformanceResourceTiming).initiatorType === "script").length,
        overflow: document.documentElement.scrollWidth > innerWidth,
        elapsedMs: Math.round(performance.now() - prior),
      }
      prior = performance.now()
      interactions.clear()
      tasks.length = 0
      return result
    } })
  })
})

test.afterEach(async ({ browser }) => {
  await mkdir(report, { recursive: true })
  await writeFile(report + "/mobile-journeys.json", JSON.stringify({
    browser: browser.version(), cpuSlowdown: rate, viewport: [390, 844],
    method: "Event Timing entries of 16 ms or longer and main thread tasks over 50 ms between checkpoints. Elapsed times include automation and fixture latency. The first sample after navigation includes page startup.",
    fixtures: "Local HTTP, WebSocket intercepted, map controls using a local background layer",
    samples,
  }, null, 2) + "\n")
  expect(errors).toEqual([])
})

function controls(page: Page) {
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  const go = (name: string) => button(name).click()
  const tab = (name: string) => page.getByRole("tab", { name, exact: true }).click()
  const check = async (screen: string, target: Locator) => {
    await expect(target).toBeVisible()
    const timing = await page.evaluate(async () => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      return (window as Window & { sampleMobile: () => { overflow: boolean } }).sampleMobile()
    })
    samples.push({ flow: test.info().title, screen, ...timing })
    expect(timing.overflow, screen).toBe(false)
  }
  const login = async () => {
    await page.goto("/app")
    await check("Sign in", button("Continue"))
    await go("Continue")
    const phone = page.getByRole("textbox", { name: /Phone number/ })
    await check("Phone", phone)
    await phone.fill("9876543210")
    await go("Send code")
    const code = page.getByRole("textbox", { name: "SMS code" })
    await check("Verification", code)
    await code.fill("000000")
    await go("Verify")
    const name = page.getByRole("textbox", { name: "Display name" })
    await check("Name", name)
    await name.fill("Demo Rider")
    await go("Continue")
    await check("Profile setup", page.getByRole("radiogroup", { name: "Gender", exact: true }))
    await page.getByRole("radio", { name: "Prefer not to say" }).check()
    await go("Get started")
    await check("Planner", page.getByRole("combobox", { name: "Where do you want to go?" }))
  }
  const plan = async () => {
    await page.getByRole("combobox", { name: "Where do you want to go?" }).fill("MG Road")
    await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
    await check("Destination", button("Confirm destination"))
    await go("Confirm destination")
    await page.getByRole("combobox", { name: "Search pickup" }).fill("Kempegowda")
    await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
    await check("Pickup", button("Confirm pickup"))
    await go("Confirm pickup")
    await check("Departure", page.getByLabel("Leave in how many minutes"))
  }
  const questions = async (scheduled = false) => {
    await go("Continue")
    await check("Seats", page.getByText("How many seats?", { exact: true }))
    await go("Continue")
    await check("Luggage", page.getByLabel("Luggage units").first())
    await go("Continue")
    await check("Preferences", page.getByText("Who can ride with you?", { exact: true }))
    await go(scheduled ? "Review schedule" : "Find matching rides")
  }
  return { button, go, tab, check, login, plan, questions }
}

test("Returning rider, profile and ride links", async ({ page }) => {
  const { go, check, login, button } = controls(page)
  await login()
  await page.reload()
  await check("Resume saved session", page.getByRole("combobox", { name: "Where do you want to go?" }))
  await go("Your profile")
  const name = page.getByRole("textbox", { name: "Display name" })
  await check("Profile details", name)
  await name.fill("Edited Rider")
  await go("Save profile")
  await check("Profile saved", page.getByText("Profile saved.", { exact: true }))
  await go("My rides")
  await check("No rides", page.getByText("No active rides yet"))
  for (const key of ["invite", "pool", "request"]) {
    await page.goto("/?" + key + "=10000000-0000-4000-8000-000000000001")
    await check("Open " + key + " link", page.getByRole("heading", { name: "My rides", exact: true }))
  }
  await go("Your profile")
  await go("Sign out")
  await check("Signed out", button("Continue"))
})

test("Review and join", async ({ page }) => {
  const { go, check, login, plan, questions, button } = controls(page)
  await login()
  await plan()
  await questions()
  await check("Matches", button("View details"))
  await go("View details")
  await check("Compatibility details", button("Keep reviewing"))
  await go("Keep reviewing")
  await go("Request to join")
  await check("Join review", button("Send join request"))
  await go("Send join request")
  await check("Pending join", page.getByText("Waiting for host").first())
})

test("Schedule lifecycle", async ({ page }) => {
  const { go, check, login, plan, questions, button } = controls(page)
  await login()
  await plan()
  await go("Schedule for later")
  await check("Schedule time", page.getByLabel("Earliest pickup"))
  const zone = page.locator("#trip-timeZone")
  const original = (await zone.innerText()).trim()
  await zone.focus()
  await zone.press("a")
  await expect(zone).toContainText(/^A/)
  for (const target of ["Asia/Tokyo", original]) {
    await zone.click()
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.type(target)
    await page.getByRole("option", { name: target, exact: true }).click()
    await expect(zone).toHaveText(target)
    await check("Change pickup timezone", zone)
  }
  await go("In 1 hour")
  await questions(true)
  await check("Schedule review", button("Publish scheduled trip"))
  await go("Publish scheduled trip")
  const listings = page.getByRole("region", { name: "Scheduled trips" })
  await check("Scheduled rides", listings)
  await listings.getByRole("button", { name: "Manage" }).click()
  await check("Manage schedule", button("Edit schedule"))
  await go("Edit schedule")
  await check("Edit schedule", page.getByLabel("Flight note"))
  await go("Cancel edit")
  await go("Close")
  await listings.getByRole("button", { name: "Cancel" }).click()
  await go("Cancel scheduled trip")
  await check("Cancelled schedule", page.getByText("Cancelled", { exact: true }))
})

test("Host, coordinate and finish", async ({ page }) => {
  const { go, check, tab, login, plan, questions, button } = controls(page)
  await login()
  await plan()
  await questions()
  await go("Create your own ride")
  await check("Create review", button("Create ride"))
  await go("Create ride")
  const request = page.getByRole("button", { name: /Review request from/ })
  await check("Host overview", request)
  await request.click()
  await check("Join review", button("Accept rider"))
  await go("Accept rider")
  await go("I’ll book the cab")
  await check("Book cab", page.getByLabel("Number plate"))
  await page.getByLabel("Number plate").fill("KA01AB1234")
  await page.getByLabel("Vehicle model").fill("Swift Dzire")
  await page.getByLabel("Provider / service").fill("Demo cab")
  await go("Confirm cab booked")
  await check("Cab confirmed", page.getByText("KA01AB1234"))
  await tab("Chat")
  await check("Chat", button("Open attachments"))
  await go("Open attachments")
  await go("Family")
  await check("Family sharing", page.getByLabel("Family link detail"))
  await chooseOption(page.getByLabel("Family link detail"), "Status only")
  await go("Create link")
  await check("Family link", page.getByRole("textbox", { name: "Family trip link" }))
  await go("Revoke")
  await expect(page.getByRole("textbox", { name: "Family trip link" })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.getByRole("textbox", { name: "Message" }).fill("Meet at the pickup point.")
  await go("Send message")
  await check("Sent message", page.getByText("Meet at the pickup point."))
  await tab("Fare")
  const amount = page.getByRole("textbox", { name: "Cab fare (₹)" })
  await check("Fare", amount)
  await amount.fill("600")
  await check("Split preview", page.locator(".fare-allocations li strong").first())
  await go("Submit fare")
  await check("Submitted fare", button("Revise fare"))
  await go("Revise fare")
  const editor = page.getByRole("dialog", { name: "Revise fare" })
  await check("Revise fare", editor)
  await editor.getByRole("button", { name: "Cancel" }).click()
  await tab("Overview")
  await page.getByText("Safety and reporting", { exact: true }).click()
  const safety = page.getByRole("region", { name: "Safety and reporting" })
  await check("Safety", safety)
  await chooseOption(safety.getByLabel("Co-rider"), "Co-rider 2")
  await safety.getByLabel("What happened?").fill("Demo safety note")
  await go("Submit report")
  await check("Report received", safety.getByText(/Report received for operator review/))
  await tab("Route")
  for (const action of ["arrived", "I boarded", "started", "dropped off", "complete"]) {
    await check("Route · " + action, button("Yes, " + action))
    await go("Yes, " + action)
  }
  await tab("Overview")
  await page.getByText("Give trip feedback", { exact: true }).click()
  const feedback = page.getByRole("region", { name: "Trip feedback" })
  await check("Feedback", feedback)
  await chooseOption(feedback.getByLabel("Co-rider"), "Co-rider 2")
  await go("Save feedback")
  await check("Completed", feedback.getByText("Feedback saved."))
  await go("Back to rides")
  await check("Ride history", page.getByRole("button", { name: /Open ride: Completed/ }))
})

test("First map gesture, keyboard and zoom", async ({ page }) => {
  const { check, button } = controls(page)
  await page.addInitScript(() => localStorage.setItem("costride.auth.session",
    JSON.stringify({ v: 1, token: "x".repeat(43), expiresAt: Date.now() + 3600000 })))
  const preview = page.locator(".city-overview")
  const live = page.locator(".location-map canvas")
  const reset = async () => {
    demoStore.reset()
    demoStore.signIn("9876543210")
    demoStore.updateProfile({ display_name: "Demo Rider" })
    await page.goto("/app")
    await expect(preview).toBeVisible()
    await expect(preview.locator("img")).toHaveJSProperty("complete", true)
    await expect(live).toHaveCount(0)
  }
  await reset()
  await check("City overview", preview)
  const box = (await preview.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const pin = () => page.waitForRequest(r => r.url().endsWith("/api/locations/check"))
  const dragged = pin()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 48, y, { steps: 4 })
  await page.mouse.up()
  const result = (await dragged).postDataJSON().point
  expect(result.lng).toBeCloseTo(77.5946 - 48 * 360 / (512 * 2 ** 11), 4)
  await check("Drag destination", button("Confirm destination"))
  await reset()
  const keyed = pin()
  await preview.press("ArrowRight")
  expect((await keyed).postDataJSON().point.lng).toBeGreaterThan(77.5946)
  await expect(live).toBeFocused()
  await check("Keyboard destination", live)
  await reset()
  await button("Zoom in").click()
  await expect(preview).toHaveCount(0)
  await check("Zoom", live)
  const centered = pin()
  await button("Use map centre").click()
  expect((await centered).postDataJSON().point).toEqual({ lat: 12.9716, lng: 77.5946 })
  await check("Use map centre", button("Confirm destination"))
})
