import { describe, expect, it } from "vitest"
import { ApiError } from "./api/errors"
import { isPinProblem, scheduleFixSubject, scheduleRecovery } from "./schedule-labels"
import { companyLabel, luggageLabel, pickupMoment, scheduleTooSoon, scheduleWindow, seatsLabel, zoneLabel } from "./schedule-review"

const now = Date.parse("2026-12-30T16:30:00Z") // 10 pm in India

describe("schedule review window", () => {
  it("separates time, day and zone", () => {
    const parts = scheduleWindow("2026-12-31T02:00:00Z", "2026-12-31T02:15:00Z", "Asia/Calcutta", now)
    expect(parts.time).toMatch(/7:30.*7:45\s?am/)
    expect(parts.date).toMatch(/^Tomorrow, Thu,? 31 Dec$/)
    expect(parts.zone).toBe("Asia/Kolkata (GMT+5:30)")
    expect(parts.reconfirmFrom).toMatch(/^7:00\s?am$/)
    expect(parts.expiresAt).toMatch(/^7:45\s?am$/)
  })

  it("names both days across midnight", () => {
    const parts = scheduleWindow("2026-12-30T18:20:00Z", "2026-12-30T18:35:00Z", "Asia/Kolkata", now)
    expect(parts.time).toMatch(/^11:50\s?pm – 12:05\s?am$/)
    expect(parts.date).toMatch(/^Today, .*30 Dec – Tomorrow, .*31 Dec$/)
    expect(parts.expiresAt).toMatch(/12:05\s?am, Tomorrow/)
  })

  it("dates a reconfirmation that opens the day before", () => {
    const parts = scheduleWindow("2026-12-30T18:40:00Z", "2026-12-30T18:55:00Z", "Asia/Kolkata", now)
    expect(parts.reconfirmFrom).toMatch(/11:40\s?pm, Today/)
  })

  it("keeps both offsets when clocks go back", () => {
    const parts = scheduleWindow("2026-11-01T05:45:00Z", "2026-11-01T06:15:00Z", "America/New_York", Date.parse("2026-11-01T03:00:00Z"))
    expect(parts.time).toMatch(/1:45.*GMT-4 – 1:15.*GMT-5/)
    expect(parts.zone).toBe("America/New York")
  })

  it("includes the year for a distant day", () => {
    expect(scheduleWindow("2027-01-05T02:00:00Z", "2027-01-05T02:15:00Z", "Asia/Kolkata", now).date).toMatch(/5 Jan 2027$/)
  })

  it("names a single pickup moment", () => {
    const soon = pickupMoment("2026-12-30T16:45:00Z", "Asia/Kolkata", now)
    expect(soon.time).toMatch(/^10:15\s?pm$/)
    expect(soon.day).toBe("Today")
    expect(pickupMoment("2027-01-05T02:00:00Z", "Asia/Kolkata", now).day).toMatch(/5 Jan 2027$/)
    expect(zoneLabel("Asia/Calcutta")).toBe("Asia/Kolkata")
  })

  it("matches the 30 minute publishing limit", () => {
    const start = new Date(now + 30 * 60_000).toISOString()
    expect(scheduleTooSoon(start, now)).toBe(false)
    expect(scheduleTooSoon(start, now + 1)).toBe(true)
  })
})

it("uses the same words as the setup questions", () => {
  expect(seatsLabel(1)).toBe("Just me")
  expect(seatsLabel(2)).toBe("Me + 1")
  expect(luggageLabel("0")).toBe("No bags")
  expect(luggageLabel(0)).toBe("No bags")
  expect(luggageLabel("")).toBe("Not set")
  expect(luggageLabel(6)).toBe("6 luggage units")
  expect(companyLabel({ womenOnly: true })).toBe("Women only")
  expect(companyLabel({ womenOnly: false })).toBe("Anyone")
})

describe("schedule recovery", () => {
  const fixes = (code: string, status = 409) => scheduleRecovery(new ApiError(code, status)).fixes

  it("offers the fix that matches each error", () => {
    expect(fixes("SCHEDULE_CONFLICT")).toEqual(["when", "rides"])
    expect(fixes("INVALID_SCHEDULE", 400)).toEqual(["when"])
    expect(fixes("CAPACITY_EXCEEDED", 400)).toEqual(["bags"])
    expect(fixes("PREFERENCE_INELIGIBLE", 403)).toEqual(["people"])
    expect(fixes("UNROUTABLE_PINS", 422)).toEqual(["pickup", "drop"])
    expect(isPinProblem("ROUTING_UNAVAILABLE")).toBe(false)
  })

  it("suggests retrying only temporary failures", () => {
    expect(scheduleRecovery(new ApiError("OFFLINE", 0)).retry).toBe(true)
    expect(scheduleRecovery(new ApiError("RATE_LIMITED", 429)).retry).toBe(true)
    expect(scheduleRecovery(new ApiError("INVALID_INPUT", 400))).toEqual({ fixes: [], retry: false })
  })

  it("tracks only the value an error depends on", () => {
    const trip = {
      pickup: { lat: 12.9, lng: 77.6, label: "A" },
      drop: { lat: 13, lng: 77.7, label: "B" },
      departureWindow: { start: "2026-12-31T02:00:00Z", end: "2026-12-31T02:15:00Z" },
      seatsNeeded: 1 as const, luggageUnits: 1, womenOnly: false, verifiedOnly: false,
    }
    const subject = (next: typeof trip) => scheduleFixSubject(["when"], { trip: next, flightNumber: null })
    expect(subject({ ...trip, luggageUnits: 2 })).toBe(subject(trip))
    expect(subject({ ...trip, departureWindow: { ...trip.departureWindow, end: "2026-12-31T02:30:00Z" } })).not.toBe(subject(trip))
  })
})
