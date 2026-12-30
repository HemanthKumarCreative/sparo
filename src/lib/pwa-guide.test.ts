import { describe, expect, it, vi } from "vitest"
import {
  captureInstallEvents,
  chromeHandoff,
  createInstallController,
  detectInstallPath,
  installCaptureScript,
  installHelp,
  installSheet,
} from "./pwa-guide"

const android = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)"
const chromeAndroid = `${android} Chrome/159.0.0.0 Mobile Safari/537.36`
const samsung = `${android} SamsungBrowser/29.0 Chrome/140.0.0.0 Mobile Safari/537.36`
const edgeAndroid = `${android} Chrome/159.0.0.0 Mobile Safari/537.36 EdgA/159.0.0.0`
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)"
const desktop = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36"

describe("installation guidance", () => {
  it.each([
    [chromeAndroid, "Linux armv81", 5, {}, "android-chrome"],
    [chromeAndroid, "Linux armv81", 5, { brands: ["Chromium", "Google Chrome"] }, "android-chrome"],
    [chromeAndroid, "Linux armv81", 5, { brands: ["Chromium", "Microsoft Edge"] }, "android-other"],
    [chromeAndroid, "Linux armv81", 5, { brave: true }, "android-other"],
    [edgeAndroid, "Linux armv81", 5, {}, "android-other"],
    ["Mozilla/5.0 (Android 15; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0", "Linux armv81", 5, {}, "android-other"],
    [`${android} Chrome/140.0 Mobile Safari/537.36 OPR/90.0`, "Linux armv81", 5, {}, "android-other"],
    [samsung, "Linux armv81", 5, {}, "android-samsung"],
    [samsung, "Linux armv81", 5, { model: "SM-S921B" }, "android-samsung"],
    [samsung, "Linux armv81", 5, { model: "Pixel 9" }, "android-other"],
    [samsung.replace("Android 10; K", "Android 14; SAMSUNG SM-S911B"), "Linux armv81", 5, {}, "android-samsung"],
    [samsung.replace("Android 10; K", "Android 14; Pixel 8"), "Linux armv81", 5, {}, "android-other"],
    [desktop.replace("Windows NT 10.0; Win64; x64", "X11; Linux x86_64"), "Linux x86_64", 5, { uaPlatform: "Android" }, "android-chrome"],
    [chromeAndroid.replace("K)", "K; wv)"), "Linux armv81", 5, {}, "android-in-app"],
    [`${chromeAndroid} Instagram 300.0`, "Linux armv81", 5, {}, "android-in-app"],
    [`${iphone} Version/18.6 Mobile/15E148 Safari/604.1`, "iPhone", 5, {}, "ios-safari"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15", "MacIntel", 5, {}, "ios-safari"],
    [`${iphone} CriOS/150.0 Mobile/15E148 Safari/604.1`, "iPhone", 5, {}, "ios-other"],
    [`${iphone} Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]`, "iPhone", 5, {}, "ios-in-app"],
    [`${iphone} Mobile/15E148`, "iPhone", 5, {}, "ios-in-app"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.6 Safari/605.1.15", "MacIntel", 0, {}, "desktop-safari"],
    [desktop, "Win32", 0, {}, "desktop-chromium"],
    [`${desktop} Edg/159.0`, "Win32", 0, {}, "desktop-chromium"],
    ["Mozilla/5.0 (Windows NT 10.0; rv:150.0) Gecko/20100101 Firefox/150.0", "Win32", 0, {}, "unsupported"],
    [chromeAndroid, "Linux armv81", 5, { secure: false }, "insecure"],
  ])("selects guidance for %s (%s, %i, %o)", (ua, platform, touch, hints, expected) => {
    expect(detectInstallPath(ua, platform, touch, hints)).toBe(expected)
  })

  it("keeps each path to a short detected sequence", () => {
    for (const help of Object.values(installHelp)) {
      expect(help.title).toBeTruthy()
      expect(help.steps.length).toBeGreaterThan(0)
      expect(help.steps.length).toBeLessThanOrEqual(3)
      expect(help.steps.every((step) => step.length > 0)).toBe(true)
    }
  })

  it("sends only the app address to Chrome", () => {
    const handoff = chromeHandoff("https://savari.example/share/secret?ride=1#x")
    expect(handoff.url).toBe("https://savari.example/app")
    expect(handoff.intent).toBe(
      "intent://savari.example/app#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fsavari.example%2Fapp;end",
    )
  })
})

const fakeWindow = (nav: Record<string, unknown> = {}, standalone = false) => {
  const media = Object.assign(new EventTarget(), { matches: standalone })
  return Object.assign(new EventTarget(), {
    navigator: { userAgent: chromeAndroid, platform: "Linux armv81", maxTouchPoints: 5, ...nav },
    matchMedia: () => media,
    isSecureContext: true,
    location: new URL("https://savari.example/"),
  })
}

const offer = (win: EventTarget, outcome: string | Error = "accepted", during?: () => void) => {
  const event = new Event("beforeinstallprompt", { cancelable: true })
  const prompt = vi.fn(async () => {
    during?.()
    if (outcome instanceof Error) throw outcome
    return { outcome }
  })
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome }) })
  win.dispatchEvent(event)
  return { event, prompt }
}

const setup = (nav?: Record<string, unknown>) => {
  const win = fakeWindow(nav)
  captureInstallEvents(win)
  return { win, controller: createInstallController(win) }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const fail = (name: string) => Object.assign(new Error(name), { name })

describe("install controller", () => {
  it("uses a prompt captured before the controller existed", async () => {
    const win = fakeWindow()
    new Function("window", installCaptureScript)(win)
    const { event, prompt } = offer(win)
    expect(event.defaultPrevented).toBe(true)
    const controller = createInstallController(win)
    expect(controller.getState().canInstall).toBe(true)
    const result = controller.install()
    expect(prompt).toHaveBeenCalledOnce()
    expect(await result).toBe("accepted")
    expect(controller.getState()).toMatchObject({ status: "accepted", canInstall: false })
  })

  it("keeps the fresh prompt offered during a dismissal", async () => {
    const { win, controller } = setup()
    let next: ReturnType<typeof offer> | undefined
    offer(win, "dismissed", () => { next = offer(win, "accepted") })
    expect(await controller.install()).toBe("dismissed")
    expect(controller.getState()).toMatchObject({ status: "dismissed", canInstall: true })
    expect(await controller.install()).toBe("accepted")
    expect(next!.prompt).toHaveBeenCalledOnce()
  })

  it("ignores a second tap while prompting", async () => {
    const { win, controller } = setup()
    const { prompt } = offer(win)
    const first = controller.install()
    expect(await controller.install()).toBe("busy")
    await first
    expect(prompt).toHaveBeenCalledOnce()
  })

  it("asks for guidance when there is no prompt or it fails", async () => {
    const { win, controller } = setup()
    expect(await controller.install()).toBe("guide")
    offer(win, new Error("nope"))
    expect(await controller.install()).toBe("guide")
    expect(controller.getState().status).toBe("unavailable")
  })

  it("drops a stale prompt after a back/forward restore", () => {
    const { win, controller } = setup()
    offer(win)
    win.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
    expect(controller.getState().canInstall).toBe(false)
  })

  it("prefers the prompt and falls back to navigator.install", async () => {
    const install = vi.fn(async () => ({}))
    const { win, controller } = setup({ userAgent: desktop, platform: "Win32", install })
    const { prompt } = offer(win, "dismissed")
    await controller.install()
    expect(prompt).toHaveBeenCalledOnce()
    expect(install).not.toHaveBeenCalled()
    expect(await controller.install()).toBe("accepted")
    expect(install).toHaveBeenCalledWith()
  })

  it("maps navigator.install errors", async () => {
    const install = vi.fn().mockRejectedValueOnce(fail("AbortError")).mockRejectedValueOnce(fail("DataError"))
    const { controller } = setup({ userAgent: desktop, platform: "Win32", install })
    expect(await controller.install()).toBe("dismissed")
    expect(await controller.install()).toBe("guide")
    expect(controller.getState().status).toBe("unavailable")
  })

  it("offers Chrome first on shortcut-only browsers", async () => {
    const { win, controller } = setup({ userAgent: edgeAndroid })
    const { prompt } = offer(win)
    expect(await controller.install()).toBe("guide")
    expect(prompt).not.toHaveBeenCalled()
    expect(installSheet(controller.getState(), false)).toMatchObject({ handoff: true, shortcut: true, installNow: false })
    expect(await controller.install({ shortcut: true })).toBe("accepted")
    expect(controller.getState().message).toMatch(/shortcut/i)
  })

  it("adds Install now when a prompt arrives late", () => {
    const { win, controller } = setup()
    expect(installSheet(controller.getState(), false).installNow).toBe(false)
    offer(win)
    expect(installSheet(controller.getState(), false).installNow).toBe(true)
  })

  it("reclassifies Samsung Internet on other devices", async () => {
    const { controller } = setup({
      userAgent: samsung,
      userAgentData: { platform: "Android", brands: [], getHighEntropyValues: async () => ({ model: "Pixel 9" }) },
    })
    await settle()
    expect(controller.getState().path).toBe("android-other")
  })

  it("reports an existing install", async () => {
    const { controller } = setup({ getInstalledRelatedApps: async () => [{ platform: "webapp" }] })
    await settle()
    expect(controller.getState()).toMatchObject({ status: "existing", canLaunch: false })
  })

  it("can launch an existing install where supported", async () => {
    const install = vi.fn(async () => ({}))
    const { controller } = setup({
      userAgent: desktop, platform: "Win32", install,
      getInstalledRelatedApps: async () => [{ platform: "webapp" }],
    })
    await settle()
    expect(controller.getState().canLaunch).toBe(true)
    await controller.launch()
    expect(install).toHaveBeenCalledOnce()
    expect(controller.getState().status).toBe("existing")
  })

  it("ignores a failed installed-app check", async () => {
    const { controller } = setup({ getInstalledRelatedApps: async () => { throw new Error("x") } })
    await settle()
    expect(controller.getState().status).toBe("idle")
  })

  it("hides installation inside the installed app", () => {
    const win = fakeWindow({}, true)
    expect(createInstallController(win).getState().standalone).toBe(true)
  })
})
