import { describe, expect, it } from "vitest"
import { pickupWindow } from "./time-zone"

describe("compact pickup windows", () => {
  it("shows a single date and zone for two times on the same day", () => {
    const label = pickupWindow("2026-08-01T04:30:00Z", "2026-08-01T04:45:00Z", "Asia/Kolkata")
    expect(label).toMatch(/10:00.*10:15/)
    expect(label.match(/2026/g)).toHaveLength(1)
    expect(label.match(/Asia\/Kolkata/g)).toHaveLength(1)
  })

  it("shows both pickup dates when the local window crosses midnight", () => {
    const label = pickupWindow("2026-08-01T18:25:00Z", "2026-08-01T18:40:00Z", "Asia/Kolkata")
    expect(label).toMatch(/1 Aug.*2 Aug/)
  })

  it("distinguishes both occurrences of the same local hour when clocks go back", () => {
    const label = pickupWindow("2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z", "America/New_York")
    expect(label).toMatch(/1:30.*GMT-4.*1:30.*GMT-5.*America\/New_York/)
  })
})
