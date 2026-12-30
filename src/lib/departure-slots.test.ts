import { expect, test } from "vitest"
import { emptyTripSettings, tripSettingsErrors, type TripSettings } from "@costride/shared"
import {
  closestSlot, dayLabel, departureDays, departureRange, presetAt, windowMinutes,
  withDeparture, withDepartureAt, withSlot, withWindow,
} from "./departure-slots"

const scheduled = (zone: string): TripSettings => ({ ...emptyTripSettings(zone), kind: "SCHEDULED" })
const range = (now: number) => departureRange("SCHEDULED", now)

test("offers only bookable five-minute slots across midnight", () => {
  const now = Date.parse("2026-12-30T15:02:00Z") // 20:32 in Kolkata
  const days = departureDays("Asia/Kolkata", range(now))
  expect(days.map(({ day }) => day)).toEqual(["2026-12-30", "2026-12-31"])
  expect(days[0]!.slots[0]!.value).toBe("2026-12-30T21:05")
  expect(days[1]!.slots.at(-1)!.value).toBe("2026-12-31T08:30")
  expect(dayLabel("2026-12-30", "Asia/Kolkata", now).name).toBe("Today")
  expect(dayLabel("2026-12-31", "Asia/Kolkata", now).name).toBe("Tomorrow")
  expect(presetAt(60, now)).toBe(Date.parse("2026-12-30T16:05:00Z"))
})

test("keeps a saved off-grid time only while it is bookable", () => {
  const now = Date.parse("2026-12-30T06:00:00Z")
  const values = (keep: number) => departureDays("UTC", range(now), keep)[0]!.slots.map((slot) => slot.value)
  expect(values(now + 62 * 60_000)).toContain("2026-12-30T07:02")
  expect(values(now + 10 * 60_000)).not.toContain("2026-12-30T06:10")
})

test("moving the start keeps the chosen window length", () => {
  const now = Date.parse("2026-12-30T20:00:00Z")
  const settings = withWindow(withDepartureAt(scheduled("UTC"), now + 60 * 60_000), 30)
  const tomorrow = departureDays("UTC", range(now))[1]!
  const moved = withSlot(settings, closestSlot(tomorrow.slots, "T21:00")!)
  expect(moved.departureStart).toBe("2026-12-31T00:00")
  expect(moved.departureEnd).toBe("2026-12-31T00:30")
  expect(windowMinutes(moved)).toBe(30)
  expect(tripSettingsErrors(moved, now)).toEqual({})
})

test("skips clock times that do not exist", () => {
  const now = Date.parse("2027-03-14T05:00:00Z") // New York jumps from 02:00 to 03:00
  const slots = departureDays("America/New_York", range(now)).flatMap((day) => day.slots)
  expect(slots.some((slot) => slot.hour === "02")).toBe(false)
  const settings = withDeparture(scheduled("America/New_York"), "2027-03-14T01:50", undefined, 15)
  expect(settings.departureEnd).toBe("2027-03-14T03:05")
})

test("leaves a repeated clock time undecided until the rider chooses", () => {
  const now = Date.parse("2027-11-07T03:00:00Z") // New York repeats 01:00-02:00
  const slots = departureDays("America/New_York", range(now)).flatMap((day) => day.slots)
  const slot = slots.find((item) => item.value === "2027-11-07T01:50")!
  expect(slot.choices).toHaveLength(2)
  const pending = withSlot(scheduled("America/New_York"), slot)
  expect(pending.departureStartOccurrence).toBeUndefined()
  expect(tripSettingsErrors(pending, now).departureStart).toMatch(/occurs twice/)
  const chosen = withDeparture(pending, pending.departureStart, "earlier")
  expect(chosen.departureEnd).toBe("2027-11-07T01:05")
  expect(chosen.departureEndOccurrence).toBe("later")
  expect(tripSettingsErrors(chosen, now)).toEqual({})
})

test("selects the only bookable occurrence of a repeated time", () => {
  const now = Date.parse("2027-11-07T05:40:00Z")
  const slots = departureDays("America/New_York", range(now)).flatMap((day) => day.slots)
  const chosen = withSlot(scheduled("America/New_York"), slots[0]!)
  expect(chosen.departureStartOccurrence).toBe("later")
  expect(tripSettingsErrors(chosen, now)).toEqual({})
})
