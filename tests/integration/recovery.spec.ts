import { expect, test, type Page, type Route } from "@playwright/test"
import { handleDemoRequest } from "../../src/lib/demo/handlers"
import { DEMO_IDS, demoStore } from "../../src/lib/demo/store"
import { emptyTripDraft, type RoutePreview, type TripDraftWrite } from "@costride/shared"
import { auditScreen } from "../e2e/screen-checks"
import { chooseOption, findDemoMatches } from "../e2e/helpers"

const error = (route: Route, status: number, code: string) =>
  route.fulfill({ status, json: { error: { code } } })

// Real client, isolated HTTP fixture. Nothing leaves the local test origin.
test.beforeEach(async ({ page }) => {
  demoStore.reset()
  demoStore.signIn("+919876543210")
  demoStore.updateProfile({ display_name: "Test Rider" })
  await page.addInitScript(() => {
    localStorage.setItem("costride.auth.session", JSON.stringify({
      v: 1, token: "T".repeat(43), expiresAt: Date.now() + 3600000,
    }))
  })
  await page.routeWebSocket("**/socket.io/**", () => {})
  await page.route("**/api/**", async route => {
    const req = route.request()
    const url = new URL(req.url())
    expect(url.origin).toBe("http://127.0.0.1:3189")
    const json = await handleDemoRequest(url.pathname.slice(5), {
      method: req.method(), body: req.postDataJSON(),
    })
    await route.fulfill({ json })
  })
})

async function openPlanner(page: Page) {
  await page.goto("/app")
  await expect(page.getByRole("combobox", { name: "Search destination" })).toBeVisible()
}

test("a saved session can retry a failed profile load without another OTP", async ({ page }) => {
  await page.route("**/api/me", route => error(route, 503, "SERVICE_UNAVAILABLE"), { times: 1 })
  await page.goto("/app")
  await page.getByRole("button", { name: "Retry loading profile" }).click({ timeout: 8000 })
  await expect(page.getByRole("combobox", { name: "Search destination" })).toBeVisible()
})

test("a conflicting draft is reviewed before any overwrite", async ({ page }) => {
  await openPlanner(page)
  let writes = 0
  const newer = emptyTripDraft()
  newer.drop.query = "Saved destination"
  await page.route("**/api/me/trip-draft", async route => {
    if (route.request().method() === "GET") return route.fulfill({
      json: { draft: { version: "abababab-1111-4111-8111-aaaaaaaaaaaa", expiresAt: new Date(Date.now() + 600000).toISOString(), data: newer } },
    })
    writes++
    return error(route, 409, "DRAFT_VERSION_CONFLICT")
  })
  const search = page.getByRole("combobox", { name: "Search destination" })
  await search.fill("My local edit")
  await search.press("Escape")
  await page.getByRole("button", { name: "Review saved draft" }).click({ timeout: 6000 })
  await expect(page.getByText("Saved destination", { exact: true })).toBeVisible()
  expect(writes).toBe(1)
  await page.getByRole("button", { name: "Use saved draft" }).click()
  await expect(search).toHaveValue("Saved destination")
  expect(writes).toBe(1)
})

test("choosing local edits submits them once against the reviewed version", async ({ page }) => {
  await openPlanner(page)
  const saved = emptyTripDraft()
  saved.drop.query = "Another device"
  const version = "abababab-1111-4111-8111-aaaaaaaaaaaa"
  const writes: TripDraftWrite[] = []
  await page.route("**/api/me/trip-draft", async route => {
    const req = route.request()
    if (req.method() === "GET") return route.fulfill({
      json: { draft: { version, expiresAt: new Date(Date.now() + 600000).toISOString(), data: saved } },
    })
    const attempt = req.postDataJSON()
    writes.push(attempt)
    if (writes.length === 1) return error(route, 409, "DRAFT_VERSION_CONFLICT")
    await route.fulfill({ json: { draft: {
      version: "abababab-1111-4111-8111-aaaaaaaaaaab",
      expiresAt: new Date(Date.now() + 600000).toISOString(),
      data: attempt.data,
    } } })
  })
  const search = page.getByRole("combobox", { name: "Search destination" })
  await search.fill("My stop")
  await search.press("Escape")
  await page.getByRole("button", { name: "Review saved draft" }).click()
  await expect(page.getByText("Another device", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Save my edits instead" }).click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1].expectedVersion).toBe(version)
  expect(writes[1].mutationId).not.toBe(writes[0].mutationId)
  expect(writes[1].data.drop.query).toBe("My stop")
  await expect(page.getByText("Only you can see this draft.")).toBeVisible()
})

test("a failed autosave waits for a rider retry and keeps the original mutation ID", async ({ page }) => {
  const writes: TripDraftWrite[] = []
  await openPlanner(page)
  await page.route("**/api/me/trip-draft", async route => {
    writes.push(route.request().postDataJSON())
    if (writes.length === 1) return error(route, 503, "SERVICE_UNAVAILABLE")
    await route.fallback()
  })
  const search = page.getByRole("combobox", { name: "Search destination" })
  await search.fill("My stop")
  await search.press("Escape")
  const retry = page.getByRole("button", { name: "Retry saving draft" })
  await expect(retry).toBeVisible()
  await search.fill("Edited after failure")
  await search.press("Escape")
  // Advance past the debounce without sleeping through a real network timeout.
  await page.clock.install()
  await page.clock.fastForward(2400)
  expect(writes).toHaveLength(1)
  await retry.click()
  await expect.poll(() => writes.length).toBe(3)
  expect(writes[1]).toEqual(writes[0])
  expect(writes[2].data.drop.query).toBe("Edited after failure")
  expect(writes[2].mutationId).not.toBe(writes[0].mutationId)
})

test("road preview keeps confirmed pins, and a rejected join can search again", async ({ page }) => {
  await page.route("**/api/routes/preview", async route => {
    const body = route.request().postDataJSON()
    const json = await handleDemoRequest("routes/preview", { method: "POST", body }) as RoutePreview
    if (body.pickup.lat === demoStore.pickup.point.lat) {
      json.route.waypoints[0].snapped.lat += .001
      json.route.waypoints[0].distanceM = 112
    }
    await route.fulfill({ json })
  })
  await openPlanner(page)
  const search = page.waitForRequest("**/api/routes/search")
  await findDemoMatches(page)
  expect((await search).postDataJSON().pickup.lat).toBe(demoStore.pickup.point.lat)
  await page.route("**/api/pools/*/join-requests", route => error(route, 409, "POOL_VERSION_CONFLICT"))
  await page.getByRole("button", { name: "Request to join" }).click()
  await page.getByRole("button", { name: "Send join request" }).click()
  await expect(page.getByText(/This pool changed/)).toBeVisible()
  await page.getByRole("button", { name: "Search again" }).click({ timeout: 5000 })
  await expect(page.getByRole("button", { name: "View details" })).toBeVisible()
})

test("unconfirmed join survives a screen change and sends only the original command on retry", async ({ page }) => {
  const attempts: { key: string, body: string | null }[] = []
  await page.route("**/api/pools/*/join-requests", async route => {
    const req = route.request()
    attempts.push({ key: req.headers()["idempotency-key"], body: req.postData() })
    if (attempts.length === 1) return error(route, 503, "SERVICE_UNAVAILABLE")
    await route.fallback()
  })
  await openPlanner(page)
  await findDemoMatches(page)
  await page.getByRole("button", { name: "Request to join" }).click()
  await page.getByRole("button", { name: "Send join request" }).click()
  const retry = page.getByRole("button", { name: "Retry the same request" })
  await expect(retry).toBeVisible()
  await page.getByRole("navigation").getByRole("button", { name: "My rides" }).click()
  await page.getByRole("navigation").getByRole("button", { name: "Plan a ride" }).click()
  await expect(retry).toBeVisible()
  // Review replaces the setup footer. Even the hidden Back action must stay
  // disabled while the result of this specific join request is unknown.
  const back = page.locator(".ride-ask-footer button").filter({ hasText: /^Back$/ })
  await expect(back).toBeDisabled()
  await expect(back).toBeHidden()
  await expect(page.getByRole("button", { name: "Keep reviewing" })).toBeHidden()
  await expect(page.getByRole("button", { name: "Search again" })).toBeHidden()
  await expect(page.getByRole("button", { name: "Clear trip draft" })).toBeDisabled()
  expect(attempts).toHaveLength(1)
  await retry.click()
  await expect(page.getByText("Waiting for host").first()).toBeVisible()
  expect(attempts[0].key).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
})

test("a failed rides request can recover in place", async ({ page }) => {
  await openPlanner(page)
  const unavailable = (route: Route) => error(route, 503, "SERVICE_UNAVAILABLE")
  await page.route("**/api/me/pools", unavailable)
  await page.getByRole("button", { name: "My rides" }).click()
  const retry = page.getByRole("button", { name: "Retry loading rides" })
  await expect(retry).toBeVisible()
  await page.unroute("**/api/me/pools", unavailable)
  await retry.click()
  await expect(page.getByRole("heading", { name: "No active rides yet" })).toBeVisible()
})

test("manual pins require valid coordinates and a service check, with editable stops offline from maps", async ({ page }) => {
  const writes: TripDraftWrite[] = []
  await openPlanner(page)
  await page.route("**/api/me/trip-draft", async route => {
    writes.push(route.request().postDataJSON())
    await route.fallback()
  })
  const manual = page.getByText("Enter coordinates", { exact: true })
  const apply = page.getByRole("button", { name: "Use coordinates" })
  const confirm = page.getByRole("button", { name: "Confirm destination" })
  await manual.click()
  await page.getByLabel("Latitude", { exact: true }).fill("91")
  await apply.click()
  const errors = page.getByRole("region", { name: "Check these 2 fields" })
  await expect(errors).toBeFocused()
  const lat = page.getByLabel("Latitude", { exact: true })
  const lng = page.getByLabel("Longitude", { exact: true })
  await expect(lat).toHaveAccessibleDescription(/Enter latitude from/)
  await expect(lng).toHaveAccessibleDescription(/Enter longitude from/)
  await expect(lng).toHaveAttribute("aria-invalid", "true")
  await errors.getByRole("link", { name: "Latitude" }).press("Enter")
  await expect(lat).toBeFocused()
  await expect(lat).toHaveValue("91")
  await expect(confirm).toHaveCount(0)
  await lat.fill(String(demoStore.drop.point.lat))
  await expect(errors).toBeHidden()
  await apply.click()
  await expect(lng).toBeFocused()
  await expect(lat).toHaveValue(String(demoStore.drop.point.lat))
  await lng.fill(String(demoStore.drop.point.lng))
  await expect(lng).toHaveAttribute("aria-invalid", "false")
  await page.route("**/api/locations/check", route => error(route, 503, "SERVICE_UNAVAILABLE"), { times: 1 })
  await apply.click()
  await expect(confirm).toBeDisabled()
  await page.getByRole("button", { name: "Retry check" }).click()
  await expect(confirm).toBeEnabled()
  await expect(page.locator(".location-pin-title")).toContainText("MG Road")
  await confirm.click()
  await page.getByRole("combobox", { name: "Search pickup" }).fill("Kempegowda")
  await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
  await page.getByRole("button", { name: "Confirm pickup" }).click()
  await expect.poll(() => writes.at(-1)?.data.pickup.confirmedAt).toBeTruthy()
  const trip = writes.at(-1)!.data
  expect(trip.drop).toMatchObject({ query: "", landmark: "", source: "MANUAL" })
  expect(trip.pickup).toMatchObject({ query: "Kempegowda", landmark: "", source: "SEARCH" })
  await expect(page.getByRole("button", { name: /Change Pickup.*Kempegowda/ })).toBeVisible()
  await page.getByRole("button", { name: /Change Destination.*MG Road/ }).click()
  await expect(page.getByRole("combobox", { name: "Search destination" })).toBeVisible()
})

test("a pin outside the service area cannot be confirmed", async ({ page }) => {
  await openPlanner(page)
  await page.route("**/api/locations/check", route => route.fulfill({
    json: { point: route.request().postDataJSON().point, inServiceArea: false },
  }))
  await page.getByRole("combobox", { name: "Search destination" }).fill("MG Road")
  await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
  await expect(page.getByText("Outside the service area. Move the pin.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Confirm destination" })).toBeDisabled()
})

test("a failed draft read protects saved edits through recovery, reload and confirmed clearing", async ({ page }) => {
  const data = emptyTripDraft()
  data.drop.query = "Saved search"
  await handleDemoRequest("me/trip-draft", {
    method: "PUT",
    body: { data, expectedVersion: null, mutationId: "abababab-1111-4111-8111-aaaaaaaaaaae" },
  })
  const writes: TripDraftWrite[] = []
  await page.route("**/api/me/trip-draft", async route => {
    if (route.request().method() === "PUT") writes.push(route.request().postDataJSON())
    await route.fallback()
  })
  const failRead = (route: Route) => error(route, 503, "SERVICE_UNAVAILABLE")
  await page.route("**/api/me/trip-draft", failRead)
  await page.goto("/app")
  const search = page.getByRole("combobox", { name: "Search destination" })
  const retry = page.getByRole("button", { name: "Retry loading trip" })
  await expect(retry).toBeVisible()
  await expect(search).toHaveCount(0)
  await page.unroute("**/api/me/trip-draft", failRead)
  await retry.click()
  await expect(search).toHaveValue("Saved search")
  await search.fill("My newer search")
  await search.press("Escape")
  await expect.poll(() => demoStore.get().tripDraft?.data.drop.query).toBe("My newer search")
  await page.reload()
  await expect(search).toHaveValue("My newer search")
  const clear = page.getByRole("button", { name: "Clear trip draft" })
  await clear.click()
  await page.getByRole("button", { name: "Keep draft" }).click()
  await expect(search).toHaveValue("My newer search")
  expect(writes).toHaveLength(1)
  await clear.click()
  await page.getByRole("button", { name: "Clear draft", exact: true }).click()
  await expect(search).toHaveValue("")
  await expect.poll(() => demoStore.get().tripDraft?.data.drop.query).toBe("")
  expect(writes).toHaveLength(2)
})

test("completed ride settlement and privacy dialogs can be reviewed without submitting", async ({ page }) => {
  const pool = demoStore.makePoolFromTrip({
    pickup: { ...demoStore.pickup.point, label: "Terminal" },
    drop: { ...demoStore.drop.point, label: "Metro" },
    departureWindow: { start: demoStore.iso(Date.now() - 3600000), end: demoStore.iso(Date.now() - 3300000) },
    seatsNeeded: 1, luggageUnits: 0,
  })
  pool.riders.push({ ...pool.riders[0]!, riderId: DEMO_IDS.peer })
  demoStore.set({ pool })
  demoStore.bumpPool({ status: "COMPLETED", booker_id: DEMO_IDS.me })
  await handleDemoRequest(`pools/${pool.id}/payments`, { method: "POST", body: { action: "CREATE_OBLIGATIONS" } })
  const payments = demoStore.ensureSettlement()
  const writes: string[] = []
  const keys: string[] = []
  let paymentsUnavailable = true
  await page.route("**/api/**", async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() !== "GET") writes.push(path)
    if (path.endsWith("/payments") && paymentsUnavailable) return error(route, 503, "SERVICE_UNAVAILABLE")
    if (path.endsWith("/blocks") && request.method() === "POST") {
      keys.push(request.headers()["idempotency-key"]!)
      if (keys.length === 1) return error(route, 503, "SERVICE_UNAVAILABLE")
    }
    await route.fallback()
  })
  await openPlanner(page)
  await page.getByRole("button", { name: "My rides" }).click()
  await page.getByRole("button", { name: /Open ride: Completed/ }).click()
  await page.getByRole("tab", { name: "Fare" }).click()
  const settlement = page.getByRole("region", { name: "UPI settlement" })
  const retry = settlement.getByRole("button", { name: "Retry settlement" })
  await expect(retry).toBeVisible()
  paymentsUnavailable = false
  await retry.click()
  const dispute = settlement.getByRole("button", { name: "Dispute", exact: true })
  await expect(dispute).toBeVisible()
  await auditScreen(page, "settlement review")
  await dispute.click()
  const dialog = page.getByRole("dialog", { name: "Report a payment issue" })
  await expect(dialog.getByRole("button", { name: "Keep reviewing" })).toBeFocused()
  await dialog.getByLabel("Payment issue").fill("Check the amount")
  await page.keyboard.press("Escape")
  await expect(dispute).toBeFocused()
  expect(demoStore.ensureSettlement()).toEqual(payments)
  await page.getByRole("tab", { name: "Overview" }).click()
  await page.getByText("Safety and reporting", { exact: true }).click()
  const safety = page.getByRole("region", { name: "Safety and reporting" })
  await chooseOption(safety.getByLabel("Co-rider"), "Co-rider 2")
  await safety.getByLabel("What happened?").fill("Demo issue")
  await safety.getByRole("button", { name: "Report and block" }).click()
  await expect(safety.getByText(/Report received for operator review/)).toBeVisible()
  await safety.getByRole("button", { name: "Retry blocking Co-rider 2" }).click()
  await expect(safety.getByText("Rider blocked from future matches.")).toBeVisible()
  expect(keys[0]).toBeTruthy()
  expect(keys).toEqual([keys[0], keys[0]])
  expect(writes.filter(path => path.endsWith("/reports"))).toHaveLength(1)
  await page.getByRole("button", { name: "Back to rides" }).click()
  await page.getByRole("button", { name: "Your profile" }).click()
  for (const name of ["Trust summary", "Blocked riders", "Privacy & account deletion"]) {
    await page.locator("summary").filter({ hasText: name }).press("Enter")
  }
  await page.getByRole("button", { name: "Unblock", exact: true }).click()
  await expect(page.getByText("You have not blocked any riders.")).toBeVisible()
  await auditScreen(page, "expanded profile")
  const deletion = page.getByRole("button", { name: "Request account deletion" })
  await deletion.click()
  const keep = page.getByRole("button", { name: "Keep my account" })
  await expect(keep).toBeFocused()
  await keep.press("Enter")
  await expect(deletion).toBeFocused()
  expect(writes.filter(path => /payments|deletion/.test(path))).toEqual([])
})

test("a host can review a replacement route and consent before leaving becomes available", async ({ page }) => {
  const pool = demoStore.makePoolFromTrip({
    pickup: { ...demoStore.pickup.point, label: "Terminal" },
    drop: { ...demoStore.drop.point, label: "Metro" },
    departureWindow: { start: demoStore.iso(Date.now() + 600000), end: demoStore.iso(Date.now() + 1500000) },
    seatsNeeded: 1, luggageUnits: 0,
  })
  pool.riders.push({ ...pool.riders[0]!, riderId: DEMO_IDS.peer })
  demoStore.set({ pool })
  demoStore.bumpPool({ status: "LOCKED", plan_state: "NEEDS_REPLAN" })
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "My rides" })).toBeVisible()
  await page.getByRole("button", { name: /Open ride:.*Terminal/ }).click()
  const leave = page.getByRole("button", { name: "Leave pool", exact: true })
  await expect(leave).toBeHidden()
  await page.getByRole("button", { name: "Propose replacement route" }).click()
  const decline = page.getByRole("button", { name: "Decline proposed route" })
  const accept = page.getByRole("button", { name: "Accept proposed route" })
  await expect(decline).toBeEnabled()
  await expect(leave).toBeHidden()
  await auditScreen(page, "proposed replacement route")
  demoStore.bumpPool({ route: null })
  const refresh = page.getByRole("button", { name: "Refresh ride", exact: true })
  await refresh.click()
  await expect(page.getByText(/Refresh the ride to load the proposed route/)).toBeVisible()
  await expect(accept).toBeDisabled()
  await expect(decline).toBeDisabled()
  demoStore.bumpPool({ route: pool.route })
  await refresh.click()
  await accept.click()
  await expect(leave).toBeEnabled()
  expect(demoStore.get().pool?.plan_state).toBe("CURRENT")
})
