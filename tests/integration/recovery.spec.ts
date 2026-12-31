import { expect, test, type Page, type Route } from "@playwright/test"
import { handleDemoRequest } from "../../src/lib/demo/handlers"
import { DEMO_IDS, demoStore } from "../../src/lib/demo/store"
import { emptyTripDraft, type RoutePreview, type TripDraftWrite } from "@costride/shared"
import { auditScreen } from "../e2e/screen-checks"
import { chooseOption, closeRideSheet, findDemoMatches, reviewDemoSchedule } from "../e2e/helpers"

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
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
}

test("a saved session can retry a failed profile load without another OTP", async ({ page }) => {
  await page.route("**/api/me", route => error(route, 503, "SERVICE_UNAVAILABLE"), { times: 1 })
  await page.goto("/app")
  await page.getByRole("button", { name: "Retry loading profile" }).click({ timeout: 8000 })
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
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
  const search = page.getByRole("combobox", { name: "Where do you want to go?" })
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
  const search = page.getByRole("combobox", { name: "Where do you want to go?" })
  await search.fill("My stop")
  await search.press("Escape")
  await page.getByRole("button", { name: "Review saved draft" }).click()
  await expect(page.getByText("Another device", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Save my edits instead" }).click()
  await expect.poll(() => writes.length).toBe(2)
  expect(writes[1].expectedVersion).toBe(version)
  expect(writes[1].mutationId).not.toBe(writes[0].mutationId)
  expect(writes[1].data.drop.query).toBe("My stop")
  await expect(page.getByText("Only you can see this draft.")).toHaveCount(0)
  await expect(page.getByText("Map providers see the area you view.")).toHaveCount(0)
})

test("a failed autosave waits for a rider retry and keeps the original mutation ID", async ({ page }) => {
  const writes: TripDraftWrite[] = []
  await openPlanner(page)
  await page.route("**/api/me/trip-draft", async route => {
    writes.push(route.request().postDataJSON())
    if (writes.length === 1) return error(route, 503, "SERVICE_UNAVAILABLE")
    await route.fallback()
  })
  const search = page.getByRole("combobox", { name: "Where do you want to go?" })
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
  const back = page.getByRole("button", { name: "Back to ride setup" })
  await expect(back).toBeDisabled()
  await expect(back).toBeHidden()
  await expect(page.getByRole("button", { name: "Back to matching rides" })).toBeHidden()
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

test("searched pins keep a service check, without asking for coordinates", async ({ page }) => {
  const writes: TripDraftWrite[] = []
  await openPlanner(page)
  await page.route("**/api/me/trip-draft", async route => {
    writes.push(route.request().postDataJSON())
    await route.fallback()
  })
  await expect(page.getByText("Enter coordinates", { exact: true })).toHaveCount(0)
  const confirm = page.getByRole("button", { name: "Confirm destination" })
  await page.route("**/api/locations/check", route => error(route, 503, "SERVICE_UNAVAILABLE"), { times: 1 })
  await page.getByRole("combobox", { name: "Where do you want to go?" }).fill("MG Road")
  await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
  await expect(confirm).toBeDisabled()
  await page.getByRole("button", { name: "Retry check" }).click()
  await expect(confirm).toBeEnabled()
  await expect(page.locator(".location-pin-title")).toContainText("MG Road")
  await expect(page.locator(".location-pin-title")).not.toHaveText(/^-?\d+\.\d+/)
  await confirm.click()
  await page.getByRole("combobox", { name: "Search pickup" }).fill("Kempegowda")
  await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
  await page.getByRole("button", { name: "Confirm pickup" }).click()
  await expect.poll(() => writes.at(-1)?.data.pickup.confirmedAt).toBeTruthy()
  const trip = writes.at(-1)!.data
  expect(trip.drop).toMatchObject({ query: "MG Road", landmark: "", source: "SEARCH" })
  expect(trip.pickup).toMatchObject({ query: "Kempegowda", landmark: "", source: "SEARCH" })
  await closeRideSheet(page)
  await expect(page.getByRole("button", { name: /Change Pickup.*Kempegowda/ })).toBeVisible()
  await page.getByRole("button", { name: /Change Destination.*MG Road/ }).click()
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
})

test("a pin outside the service area cannot be confirmed", async ({ page }) => {
  await openPlanner(page)
  await page.route("**/api/locations/check", route => route.fulfill({
    json: { point: route.request().postDataJSON().point, inServiceArea: false },
  }))
  await page.getByRole("combobox", { name: "Where do you want to go?" }).fill("MG Road")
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
  const search = page.getByRole("combobox", { name: "Where do you want to go?" })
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
  await expect(page.getByRole("button", { name: "Clear trip draft" })).toHaveCount(0)
  await search.fill("MG Road")
  await page.getByRole("option", { name: /MG Road Metro Station/ }).click()
  await page.getByRole("button", { name: "Confirm destination" }).click()
  const pickup = page.getByRole("combobox", { name: "Search pickup" })
  await pickup.fill("Kempegowda")
  await page.getByRole("option", { name: /Kempegowda International Airport/ }).click()
  await page.getByRole("button", { name: "Confirm pickup" }).click()
  await closeRideSheet(page)
  const clear = page.getByRole("button", { name: "Clear trip draft" })
  await clear.click()
  await page.getByRole("button", { name: "Keep draft" }).click()
  await expect(page.getByRole("heading", { name: "Review your ride" })).toBeVisible()
  await clear.click()
  await page.getByRole("button", { name: "Clear draft", exact: true }).click()
  await expect(search).toHaveValue("")
  await expect.poll(() => demoStore.get().tripDraft?.data.drop.query).toBe("")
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

test("profile setup offers visible gender choices and saves the chosen one", async ({ page }) => {
  demoStore.updateProfile({ display_name: "Rider 3210" })
  let failSave = true
  const saved: unknown[] = []
  await page.route("**/api/me", async route => {
    if (route.request().method() !== "PATCH") return route.fallback()
    saved.push(route.request().postDataJSON().gender)
    if (failSave) return error(route, 503, "SERVICE_UNAVAILABLE")
    return route.fallback()
  })
  await page.goto("/app")
  const next = page.getByRole("button", { name: "Continue", exact: true })
  const start = page.getByRole("button", { name: "Get started" })
  const choice = (name: string) => page.getByRole("radio", { name, exact: true })
  await page.getByRole("textbox", { name: "Display name" }).fill("Test Rider")
  await next.click()

  await expect(choice("Woman")).toBeFocused()
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0)
  await auditScreen(page, "gender choices")
  await start.click()
  const missing = page.getByText("Choose an option to continue.")
  await expect(missing).toBeVisible()
  await expect(choice("Woman")).toBeFocused()
  expect(saved).toEqual([])

  await page.getByText("Another identity").click()
  await expect(choice("Another identity")).toBeChecked()
  await expect(missing).toBeHidden()
  await page.keyboard.press("ArrowUp")
  await expect(choice("Man")).toBeChecked()
  await page.keyboard.press("ArrowUp")
  await expect(choice("Woman")).toBeChecked()
  await auditScreen(page, "gender chosen")

  await page.getByRole("button", { name: "Back" }).click()
  await next.click()
  await expect(choice("Woman")).toBeChecked()
  await expect(choice("Woman")).toBeFocused()

  await start.click()
  await expect(page.locator(".status[data-tone=error]")).toBeVisible()
  await expect(choice("Woman")).toBeChecked()
  failSave = false
  await start.click()
  await expect(page.getByRole("combobox", { name: "Where do you want to go?" })).toBeVisible()
  expect(saved).toEqual(["WOMAN", "WOMAN"])
  await page.getByRole("button", { name: "Your profile" }).click()
  await expect(page.getByRole("combobox", { name: "Gender" })).toHaveText("Woman")
})

const failPublishing = (page: Page, status: number, code: string) =>
  page.route("**/api/scheduled-pools", route =>
    route.request().method() === "POST" ? error(route, status, code) : route.fallback())

test("an overlapping schedule offers a new time and clears once it changes", async ({ page }) => {
  await failPublishing(page, 409, "SCHEDULE_CONFLICT")
  await openPlanner(page)
  const review = await reviewDemoSchedule(page)
  await review.getByRole("button", { name: "Publish scheduled trip" }).click()
  const problem = review.getByRole("alert").filter({ hasText: /overlaps a scheduled commitment/ })
  await expect(problem).toBeVisible()
  await expect(review.getByRole("button", { name: "My rides" })).toBeVisible()
  await auditScreen(page, "schedule overlap")
  await review.getByRole("button", { name: "Change time" }).click()
  await page.getByRole("button", { name: "In 3 hours", exact: true }).click()
  await page.getByRole("button", { name: "Done", exact: true }).click()
  await expect(problem).toHaveCount(0)
  await expect(review.getByRole("button", { name: "Edit pickup time" })).toBeFocused()
})

test("unroutable pins lead back to the stop editor", async ({ page }) => {
  await page.route("**/api/routes/preview", route => error(route, 422, "UNROUTABLE_PINS"))
  await failPublishing(page, 422, "UNROUTABLE_PINS")
  await openPlanner(page)
  const review = await reviewDemoSchedule(page)
  await expect(review.getByText(/No driving route connects these pins/)).toBeVisible()
  await review.getByRole("button", { name: "Publish scheduled trip" }).click()
  await expect(review.getByRole("alert")).toContainText("No driving route")
  await review.getByRole("alert").locator("..").getByRole("button", { name: "Edit pickup" }).click()
  await expect(page.getByRole("combobox", { name: "Search pickup" })).toBeVisible()
  await page.getByRole("button", { name: "Back to trip review" }).click()
  await expect(review.getByRole("button", { name: /Edit Pickup Kempegowda/ })).toBeFocused()
})

test("long addresses expand and a failed estimate can be retried", async ({ page }) => {
  await page.route("**/api/places/details", async route => {
    const place = await handleDemoRequest("places/details", { method: "POST", body: route.request().postDataJSON() }) as { label: string }
    await route.fulfill({ json: { ...place, label: `${place.label}, Gubbi Thotadappa Road, Railway Colony, Okalipura, Bengaluru, Bangalore North, Bengaluru Urban, Karnataka, 560023, India` } })
  })
  await page.route("**/api/routes/preview", route => error(route, 503, "ROUTING_UNAVAILABLE"))
  await openPlanner(page)
  const review = await reviewDemoSchedule(page)
  await review.getByRole("button", { name: "Show full addresses" }).click()
  await expect(review.getByRole("button", { name: "Show shorter addresses" })).toHaveAttribute("aria-expanded", "true")
  await page.unroute("**/api/routes/preview")
  await review.getByRole("button", { name: "Retry", exact: true }).click()
  await expect(review.getByText(/without traffic/)).toBeVisible()
})

test("an unconfirmed schedule locks edits and resends the original request", async ({ page }) => {
  const attempts: { key: string, body: string | null }[] = []
  await page.route("**/api/scheduled-pools", async route => {
    const req = route.request()
    if (req.method() !== "POST") return route.fallback()
    attempts.push({ key: req.headers()["idempotency-key"], body: req.postData() })
    if (attempts.length === 1) return error(route, 503, "SERVICE_UNAVAILABLE")
    await route.fallback()
  })
  await page.clock.install()
  await openPlanner(page)
  const review = await reviewDemoSchedule(page)
  await review.getByRole("button", { name: "Publish scheduled trip" }).click()
  const retry = review.getByRole("button", { name: "Retry scheduled publishing" })
  await expect(retry).toBeVisible()
  for (const name of [/Back to ride setup/, /Edit pickup time/, /Edit Pickup (?!time)/, /Edit Seats/, /Clear trip draft/])
    await expect(review.getByRole("button", { name })).toBeDisabled()
  await review.getByRole("button", { name: "My rides" }).click()
  await page.getByRole("navigation").getByRole("button", { name: "Plan a ride" }).click()
  await page.clock.fastForward("00:40:00")
  await retry.click()
  await expect(page.getByRole("region", { name: "Scheduled trips" })).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(attempts[1]).toEqual(attempts[0])
})
