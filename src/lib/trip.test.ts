import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyTripDraft, emptyTripSettings } from "@costride/shared";
import { tripFromDraft } from "./trip";
import { availableTimeZones } from "./time-zone";

describe("worldwide client departure requests", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("sends only the explicitly resolved UTC window to routing", () => {
    const data = emptyTripDraft();
    for (const kind of ["pickup", "drop"] as const)
      data[kind] = {
        ...data[kind],
        point: { lat: 40.7, lng: -74 },
        confirmedAt: "2026-11-01T06:15:00Z",
      };
    data.settings = {
      ...emptyTripSettings("America/New_York"),
      departureStart: "2026-11-01T01:20",
      departureEnd: "2026-11-01T01:35",
      departureStartOccurrence: "later",
      departureEndOccurrence: "later",
    };
    expect(tripFromDraft(data).departureWindow).toEqual({
      start: "2026-11-01T06:20:00.000Z",
      end: "2026-11-01T06:35:00.000Z",
    });
    delete data.settings.departureStartOccurrence;
    expect(() => tripFromDraft(data)).toThrow(
      "Confirm both pins and a departure window first",
    );
  });
  it("keeps worldwide named-zone choices available on older WebViews", () => {
    vi.stubGlobal(
      "Intl",
      Object.create(Intl, { supportedValuesOf: { value: undefined } }),
    );
    const choices = availableTimeZones("America/New_York");
    for (const zone of [
      "UTC",
      "Asia/Kolkata",
      "America/New_York",
      "Europe/Berlin",
      "Australia/Sydney",
    ])
      expect(choices).toContain(zone);
    expect(choices.length).toBeGreaterThan(350);
  });
});
