import { describe, expect, it } from "vitest"
import { detectInstallGuide, installGuides } from "./pwa-guide"

describe("installation guidance", () => {
  it.each([
    ["Mozilla Android Chrome/130", "Linux arm", 0, "android-chrome"],
    ["Mozilla Android Chrome/130 EdgA/130", "Linux arm", 0, "android-edge"],
    ["Mozilla Android Chrome/130 SamsungBrowser/27", "Linux arm", 0, "android-samsung"],
    ["Mozilla iPhone Version/18 Safari/605", "iPhone", 5, "iphone-safari"],
    ["Mozilla Macintosh Version/18 Safari/605", "MacIntel", 5, "ipad-safari"],
    ["Mozilla iPhone CriOS/130 Safari/605", "iPhone", 5, "ios-chrome"],
    ["Mozilla Macintosh Safari/605", "MacIntel", 0, "desktop-safari"],
    ["Mozilla Chrome/130 Edg/130", "Win32", 0, "desktop-edge"],
    ["Mozilla Android Chrome/130 Instagram", "Linux arm", 0, "unsupported"],
    ["Mozilla Firefox/130", "Win32", 0, "unsupported"],
  ])("selects guidance for %s", (ua, platform, touch, expected) => {
    expect(detectInstallGuide(ua, platform, touch)).toBe(expected)
  })
  it("provides a complete sequence for every choice", () => {
    for (const guide of Object.values(installGuides)) {
      expect(guide.steps.length).toBeGreaterThanOrEqual(3)
      expect(guide.steps.every((step) => step.title && step.body)).toBe(true)
    }
  })
})
