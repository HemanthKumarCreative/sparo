import { expect, test } from "vitest"
import { liveDepartureDeadlines, liveDepartureValid } from "../contracts/journeys"

const start = Date.parse("2026-12-19T10:00:00Z")
const windowAt = (duration: number) => ({
  start: new Date(start).toISOString(),
  end: new Date(start + duration).toISOString(),
})

test("live eligibility changes at the lead time and after the inclusive grace period", () => {
  const ride = windowAt(900_000)
  const [eligible, expired] = liveDepartureDeadlines(ride)
  expect(eligible).toBe(start - 1_800_000)
  expect(expired).toBe(start + 60_001)
  expect(liveDepartureValid(ride, eligible! - 1)).toBe(false)
  expect(liveDepartureValid(ride, eligible)).toBe(true)
  expect(liveDepartureValid(ride, expired! - 1)).toBe(true)
  expect(liveDepartureValid(ride, expired)).toBe(false)
})

test("a short departure window expires before the grace period", () => {
  const ride = windowAt(30_000)
  const [, , end] = liveDepartureDeadlines(ride)
  expect(end).toBe(start + 30_000)
  expect(liveDepartureValid(ride, end! - 1)).toBe(true)
  expect(liveDepartureValid(ride, end)).toBe(false)
})
