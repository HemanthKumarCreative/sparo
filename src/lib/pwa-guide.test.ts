import { describe, expect, it } from "vitest"
import { detectInstallPath, installHelp } from "./pwa-guide"

describe("installation guidance", () => {
  it.each([
    ["Mozilla Android Chrome/130", "Linux arm", 0, "chromium"],
    ["Mozilla Android Chrome/130 EdgA/130", "Linux arm", 0, "chromium"],
    ["Mozilla Android Chrome/130 SamsungBrowser/27", "Linux arm", 0, "chromium"],
    ["Mozilla iPhone Version/18 Safari/605", "iPhone", 5, "ios-safari"],
    ["Mozilla Macintosh Version/18 Safari/605", "MacIntel", 5, "ios-safari"],
    ["Mozilla iPhone CriOS/130 Safari/605", "iPhone", 5, "ios-other"],
    ["Mozilla Macintosh Safari/605", "MacIntel", 0, "desktop-safari"],
    ["Mozilla Chrome/130 Edg/130", "Win32", 0, "chromium"],
    ["Mozilla Android Chrome/130 Instagram", "Linux arm", 0, "in-app"],
    ["Mozilla Firefox/130", "Win32", 0, "unsupported"],
  ])("selects guidance for %s", (ua, platform, touch, expected) => {
    expect(detectInstallPath(ua, platform, touch)).toBe(expected)
  })
  it("keeps each path to a short detected sequence", () => {
    for (const help of Object.values(installHelp)) {
      expect(help.title).toBeTruthy()
      expect(help.steps.length).toBeGreaterThan(0)
      expect(help.steps.length).toBeLessThanOrEqual(3)
      expect(help.steps.every((step) => step.length > 0)).toBe(true)
    }
  })
})
