import { afterEach, describe, expect, it, vi } from "vitest";
import { locate } from "./location";

function setupBrowser() {
  const browser = vi.fn(
    (
      done: PositionCallback,
      _failed: PositionErrorCallback | null | undefined,
      options: PositionOptions | undefined,
    ) => {
      void _failed;
      done({
        coords: { latitude: 52.52, longitude: 13.405, accuracy: 25 },
        timestamp: Date.now(),
      } as GeolocationPosition);
      return options;
    },
  );
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition: browser } });
  return { browser };
}

describe("browser geolocation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("returns a browser observation on explicit request", async () => {
    const { browser } = setupBrowser();
    const result = await locate(new AbortController().signal);
    expect(result).toMatchObject({
      point: { lat: 52.52, lng: 13.405 },
      source: "BROWSER",
      accuracyM: 25,
    });
    expect(browser).toHaveBeenCalledTimes(1);
    expect(browser.mock.calls[0]?.[2]).toEqual({
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 8000,
    });
  });

  it("allows cached fixes when automatic", async () => {
    const { browser } = setupBrowser();
    await locate(new AbortController().signal, { automatic: true });
    expect(browser.mock.calls[0]?.[2]?.maximumAge).toBe(60_000);
  });

  it("rejects stale fixes and honors abort", async () => {
    const browser = vi.fn((done: PositionCallback) =>
      done({
        coords: { latitude: 0, longitude: 0, accuracy: 10 },
        timestamp: Date.now() - 61_000,
      } as GeolocationPosition),
    );
    vi.stubGlobal("navigator", { geolocation: { getCurrentPosition: browser } });
    await expect(locate(new AbortController().signal)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    browser.mockImplementation(() => {});
    const controller = new AbortController();
    const result = locate(controller.signal);
    controller.abort();
    await expect(result).rejects.toMatchObject({ code: "ABORTED" });
  });
});