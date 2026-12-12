import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_CURRENT_LOCATION } from "./demo/mode";

vi.mock("./demo/mode", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./demo/mode")>();
  return {
    ...actual,
    isDemoMode: vi.fn(() => false),
  };
});

import { isDemoMode } from "./demo/mode";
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
  vi.stubGlobal("window", { isSecureContext: true });
  return { browser };
}

describe("browser geolocation", () => {
  beforeEach(() => {
    vi.mocked(isDemoMode).mockReturnValue(false);
    vi.stubGlobal("window", { isSecureContext: true });
  });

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
    vi.stubGlobal("window", { isSecureContext: true });
    await expect(locate(new AbortController().signal)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    browser.mockImplementation(() => {});
    const controller = new AbortController();
    const result = locate(controller.signal);
    controller.abort();
    await expect(result).rejects.toMatchObject({ code: "ABORTED" });
  });

  it("rejects insecure HTTP origins before prompting", async () => {
    const { browser } = setupBrowser();
    vi.stubGlobal("window", { isSecureContext: false });
    await expect(locate(new AbortController().signal)).rejects.toMatchObject({
      code: "INSECURE",
    });
    expect(browser).not.toHaveBeenCalled();
  });

  it("uses Innovative Multiplex Marathahalli in demo mode", async () => {
    vi.mocked(isDemoMode).mockReturnValue(true);
    const { browser } = setupBrowser();
    const result = await locate(new AbortController().signal, {
      automatic: true,
    });
    expect(result).toMatchObject({
      point: DEMO_CURRENT_LOCATION.point,
      source: "BROWSER",
      accuracyM: 18,
    });
    expect(browser).not.toHaveBeenCalled();
  });
});