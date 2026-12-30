// Shared by the React app and the static /welcome page, which inlines this file.
// Keep it free of imports.

/**
 * @typedef {"android-chrome"|"android-samsung"|"android-other"|"android-in-app"|"ios-safari"|"ios-other"|"ios-in-app"|"desktop-chromium"|"desktop-safari"|"unsupported"|"insecure"} InstallPath
 * @typedef {"idle"|"accepted"|"dismissed"|"existing"|"unavailable"} InstallStatus
 * @typedef {"accepted"|"dismissed"|"guide"|"busy"|"none"} InstallResult
 * @typedef {{ title: string, steps: string[] }} InstallHelp
 * @typedef {{ secure?: boolean, uaPlatform?: string, brands?: string[], brave?: boolean, model?: string }} InstallHints
 * @typedef {{ path: InstallPath, standalone: boolean, status: InstallStatus, message: string, canInstall: boolean, canLaunch: boolean, done: boolean, busy: boolean, handoff: { url: string, intent: string } }} InstallState
 * @typedef {Event & { prompt: () => Promise<unknown>, userChoice: Promise<{ outcome: string }> }} InstallEvent
 */

/** @type {Record<InstallPath, InstallHelp>} */
export const installHelp = {
  "android-chrome": { title: "Install Savari from Chrome", steps: ["Tap the three-dot menu in Chrome.", "Tap Install and create shortcut. Older versions say Add to home screen.", "Choose Install and confirm. Skip Create shortcut."] },
  "android-samsung": { title: "Install Savari from Samsung Internet", steps: ["Open the browser menu.", "Tap Add page to, then Home screen.", "Tap Add."] },
  "android-other": { title: "Install Savari with Chrome", steps: ["This browser can only add a shortcut. Chrome installs Savari as an app.", "Open Savari in Chrome, then tap Install Savari. You may need to sign in again."] },
  "android-in-app": { title: "Open Savari in Chrome", steps: ["Apps can't be installed from inside another app.", "Open Savari in Chrome, then tap Install Savari."] },
  "ios-safari": { title: "Add Savari to your Home Screen", steps: ["Tap Share. On some Safari layouts, open the Page Menu first.", "Tap Add to Home Screen.", "Tap Add. Leave Open as Web App on if it is shown."] },
  "ios-other": { title: "Add Savari to your Home Screen", steps: ["Open this browser's Share menu.", "Tap Add to Home Screen.", "Tap Add."] },
  "ios-in-app": { title: "Open Savari in Safari", steps: ["Open this app's menu and choose to open the page in your browser.", "In Safari, tap Share, then Add to Home Screen.", "Tap Add."] },
  "desktop-chromium": { title: "Install Savari from this browser", steps: ["Select the install icon in the address bar, or open the browser menu.", "In Chrome, choose Cast, save, and share. In Edge, choose Apps or More tools.", "Choose the option to install Savari and confirm."] },
  "desktop-safari": { title: "Add Savari to the Dock", steps: ["Choose File, then Add to Dock. You can also use Share, then Add to Dock.", "Confirm the name Savari."] },
  unsupported: { title: "Continue in this browser", steps: ["You can keep using Savari here without installing it.", "To install later, open Savari in Chrome, Edge, or Safari."] },
  insecure: { title: "Installing needs a secure address", steps: ["Browsers only install apps from an HTTPS address.", "Open Savari at its HTTPS address and try again."] },
}

const shortcutHelp = { title: "Add a Savari shortcut", steps: ["Open the browser menu.", "Choose Add to Home screen or a similar option.", "Confirm to add the shortcut."] }

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|\bLine\/|; wv\)|WebView|Snapchat|TikTok|musical_ly|BytedanceWebview|LinkedInApp|MicroMessenger/i
const OTHER_ANDROID = /EdgA|Edg\/|OPR|OPT\/|Opera|Firefox|YaBrowser|UCBrowser|MiuiBrowser|HeyTapBrowser|VivoBrowser|HuaweiBrowser|Vivaldi|DuckDuckGo|Brave|PHX|Whale|Silk|Kiwi/i
const SAMSUNG_MODEL = /samsung|^(SM|GT|SGH|SCH|SPH|SHV|SHW|SCG|SCV)-?|^SC-?\d/i

/** @param {string} ua */
const modelFromUserAgent = (ua) => {
  const model = /Android [\d.]+;\s*([^;)]+)/i.exec(ua)?.[1]?.replace(/ Build\/.*$/, "").trim() ?? ""
  return model === "K" || /^(Mobile|Tablet|wv)$/i.test(model) ? "" : model
}

/** @param {string} ua @param {string} platform @param {number} touch @param {InstallHints} [hints] @returns {InstallPath} */
export function detectInstallPath(ua, platform, touch, hints = {}) {
  if (hints.secure === false) return "insecure"
  const ipad = /iPad/i.test(ua) || (platform === "MacIntel" && touch > 1)
  if (ipad || /iPhone|iPod/i.test(ua)) {
    if (IN_APP.test(ua) || /GSA\//.test(ua)) return "ios-in-app"
    if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser/i.test(ua)) return "ios-other"
    return /Safari/i.test(ua) ? "ios-safari" : "ios-in-app"
  }
  if (/Android/i.test(ua) || hints.uaPlatform === "Android") {
    if (IN_APP.test(ua)) return "android-in-app"
    if (/SamsungBrowser/i.test(ua)) {
      const model = hints.model || modelFromUserAgent(ua)
      return !model || SAMSUNG_MODEL.test(model) ? "android-samsung" : "android-other"
    }
    const named = (hints.brands ?? []).filter((brand) => !/not.?a.?brand|^Chromium$/i.test(brand))
    const otherBrand = named.length > 0 && !named.some((brand) => /Google Chrome/i.test(brand))
    if (hints.brave || otherBrand || OTHER_ANDROID.test(ua) || !/Chrome\//.test(ua)) return "android-other"
    return "android-chrome"
  }
  if (/Edg\//i.test(ua) || (/Chrome|Chromium/i.test(ua) && !/OPR/i.test(ua))) return "desktop-chromium"
  if (/Mac/i.test(platform) && /Safari/i.test(ua) && !/Firefox/i.test(ua)) return "desktop-safari"
  return "unsupported"
}

/** Always targets /app so ride and share details stay out of the link. @param {string} href */
export function chromeHandoff(href) {
  const target = new URL("/app", href)
  const scheme = target.protocol.slice(0, -1)
  return {
    url: target.href,
    intent: `intent://${target.host}/app#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(target.href)};end`,
  }
}

// A literal so bundling cannot inject helpers that the inline copy would lack.
const captureSource = `function (win) {
  if (win.__savariInstall) return win.__savariInstall;
  var store = win.__savariInstall = { event: null, installed: false, listeners: [] };
  var notify = function () { store.listeners.forEach(function (listener) { listener(); }); };
  win.addEventListener("beforeinstallprompt", function (event) { event.preventDefault(); store.event = event; notify(); });
  win.addEventListener("appinstalled", function () { store.event = null; store.installed = true; notify(); });
  win.addEventListener("pageshow", function (event) { if (event.persisted) { store.event = null; notify(); } });
  return store;
}`

/** Runs in <head> so a prompt fired before hydration is kept. */
export const installCaptureScript = `(${captureSource})(window)`

/** @param {any} win */
export function captureInstallEvents(win) {
  if (win.__savariInstall) return win.__savariInstall
  // Fallback for documents served without the inline script.
  const store = { event: /** @type {Event | null} */ (null), installed: false, listeners: /** @type {(() => void)[]} */ ([]) }
  const notify = () => store.listeners.forEach((listener) => listener())
  win.__savariInstall = store
  win.addEventListener("beforeinstallprompt", (/** @type {Event} */ event) => { event.preventDefault(); store.event = event; notify() })
  win.addEventListener("appinstalled", () => { store.event = null; store.installed = true; notify() })
  win.addEventListener("pageshow", (/** @type {PageTransitionEvent} */ event) => { if (event.persisted) { store.event = null; notify() } })
  return store
}

const messages = {
  accepted: "Savari is installing. The app icon can take a few moments to appear.",
  shortcut: "Your Savari shortcut was added. Check your home screen.",
  existing: "Savari is installed on this device.",
  unavailable: "The browser prompt is unavailable. Follow the steps for this browser.",
}

/** @param {any} win */
export function createInstallController(win) {
  const nav = win.navigator
  const store = captureInstallEvents(win)
  const media = win.matchMedia("(display-mode: standalone)")
  const handoff = chromeHandoff(win.location.href)
  const hasInstallApi = typeof nav.install === "function"
  /** @type {InstallHints} */
  const hints = {
    secure: win.isSecureContext !== false,
    uaPlatform: nav.userAgentData?.platform,
    brands: nav.userAgentData?.brands?.map((/** @type {{ brand: string }} */ item) => item.brand),
    brave: Boolean(nav.brave),
  }
  const detect = () => detectInstallPath(nav.userAgent, nav.platform, nav.maxTouchPoints, hints)
  const subscribers = new Set()
  let path = detect()
  /** @type {InstallStatus} */
  let status = store.installed ? "accepted" : "idle"
  let existing = false
  let busy = false
  let apiBroken = false

  const build = () => {
    const standalone = Boolean(media.matches || nav.standalone)
    // A live prompt means the app is not installed, whatever an earlier check said.
    const current = status !== "accepted" && existing && !store.event ? "existing" : status
    const done = current === "accepted" || current === "existing"
    const api = hasInstallApi && !apiBroken && !path.startsWith("ios") && path !== "insecure"
    const message = current === "accepted"
      ? (path === "android-other" ? messages.shortcut : messages.accepted)
      : current === "existing" || current === "unavailable" ? messages[current] : ""
    return /** @type {InstallState} */ ({
      path, standalone, status: current, message, done, busy, handoff,
      canInstall: !standalone && !done && (Boolean(store.event) || api),
      canLaunch: !standalone && current === "existing" && api,
    })
  }
  let state = build()
  const update = () => {
    state = build()
    subscribers.forEach((notify) => notify())
  }

  store.listeners.push(() => {
    if (store.installed) status = "accepted"
    else if (store.event && status === "unavailable") status = "idle"
    update()
  })
  media.addEventListener("change", update)

  if (path === "android-samsung" && nav.userAgentData?.getHighEntropyValues) {
    Promise.resolve()
      .then(() => nav.userAgentData.getHighEntropyValues(["model"]))
      .then((values) => { hints.model = values?.model; path = detect(); update() })
      .catch(() => {})
  }
  if (typeof nav.getInstalledRelatedApps === "function" && !state.standalone) {
    Promise.resolve()
      .then(() => nav.getInstalledRelatedApps())
      .then((apps) => {
        existing = Array.isArray(apps) && apps.some((app) => !app.platform || app.platform === "webapp")
        if (existing) update()
      })
      .catch(() => {})
  }

  /** @param {InstallStatus} next @param {InstallResult} result */
  const finish = (next, result) => {
    busy = false
    status = store.installed ? "accepted" : next
    update()
    return status === "accepted" ? /** @type {InstallResult} */ ("accepted") : result
  }

  /** Call straight from a click handler: the browser needs the user gesture. @param {{ shortcut?: boolean }} [options] @returns {Promise<InstallResult>} */
  const install = async ({ shortcut = false } = {}) => {
    if (busy) return "busy"
    if (state.standalone || state.done) return "none"
    if (!shortcut && (path === "android-other" || path === "android-in-app")) return "guide"
    if (!state.canInstall) return "guide"
    /** @type {InstallEvent | null} */
    const event = store.event
    store.event = null
    busy = true
    update()
    try {
      if (event) {
        await event.prompt()
        const { outcome } = await event.userChoice
        return outcome === "accepted" ? finish("accepted", "accepted") : finish("dismissed", "dismissed")
      }
      await nav.install()
      return finish("accepted", "accepted")
    } catch (error) {
      if (!event && /** @type {Error} */ (error)?.name === "AbortError") return finish("dismissed", "dismissed")
      if (!event) apiBroken = true
      return finish("unavailable", "guide")
    }
  }

  const launch = async () => {
    if (busy || !state.canLaunch) return
    busy = true
    update()
    try { await nav.install() } catch { /* The installed message stays. */ }
    busy = false
    update()
  }

  return {
    getState: () => state,
    /** @param {() => void} notify */
    subscribe: (notify) => { subscribers.add(notify); return () => { subscribers.delete(notify) } },
    install,
    launch,
  }
}

/** @type {ReturnType<typeof createInstallController> | undefined} */
let sharedController
export const getInstallController = () => (sharedController ??= createInstallController(window))

/** @param {InstallState} state @param {boolean} shortcutSteps */
export function installSheet(state, shortcutSteps) {
  if (shortcutSteps) return { ...shortcutHelp, handoff: false, shortcut: false, installNow: false }
  const shortcut = state.path === "android-other"
  const handoff = shortcut || state.path === "android-in-app"
  return { ...installHelp[state.path], handoff, shortcut, installNow: !handoff && state.canInstall }
}

/** @param {string} url */
export async function copyInstallLink(url) {
  try {
    await navigator.clipboard.writeText(url)
    return "Link copied. Paste it into Chrome."
  } catch {
    return `Copy this link into Chrome: ${url}`
  }
}

/** @param {ParentNode | null} root */
export function bindInstall(root) {
  if (!(root instanceof HTMLElement) || root.dataset.installBound === "1") return
  /** @param {string} name @returns {any} */
  const find = (name) => root.querySelector(`[data-install-${name}]`)
  const button = find("button")
  const sheet = find("sheet")
  if (!(button instanceof HTMLButtonElement) || !(sheet instanceof HTMLDialogElement)) return
  root.dataset.installBound = "1"
  const ac = new AbortController()
  const { signal } = ac
  const controller = getInstallController()
  const status = find("status")
  const launch = find("launch")
  const steps = find("sheet-steps")
  const now = find("now")
  const chrome = find("chrome")
  const copy = find("copy")
  const copied = find("copied")
  const shortcut = find("shortcut")
  const close = find("sheet-close")
  let shortcutSteps = false

  const setText = (node, text) => { node.hidden = !text; node.textContent = text }
  const render = () => {
    const state = controller.getState()
    button.hidden = state.standalone || state.done
    launch.hidden = !state.canLaunch
    setText(status, state.standalone ? "Savari is running as an installed app." : state.message)
    if (state.done && sheet.open) sheet.close()
    const view = installSheet(state, shortcutSteps)
    find("sheet-title").textContent = view.title
    steps.toggleAttribute("data-plain", view.handoff)
    steps.replaceChildren(...view.steps.map((step) => Object.assign(document.createElement("li"), { textContent: step })))
    now.hidden = !view.installNow
    chrome.hidden = copy.hidden = !view.handoff
    chrome.href = state.handoff.intent
    shortcut.hidden = !view.shortcut
    close.classList.toggle("site-button-primary", !view.handoff && !view.installNow)
    close.classList.toggle("site-button-outline", view.handoff || view.installNow)
  }
  /** @param {Promise<InstallResult>} pending */
  const handle = async (pending, asShortcut = false) => {
    const result = await pending
    if (result === "busy") return
    if (result !== "guide") { if (sheet.open) sheet.close(); return }
    shortcutSteps = asShortcut
    setText(copied, "")
    render()
    if (!sheet.open) sheet.showModal()
    ;(chrome.hidden ? close : chrome).focus()
  }

  button.addEventListener("click", () => handle(controller.install()), { signal })
  now.addEventListener("click", () => handle(controller.install()), { signal })
  shortcut.addEventListener("click", () => handle(controller.install({ shortcut: true }), true), { signal })
  launch.addEventListener("click", () => controller.launch(), { signal })
  copy.addEventListener("click", async () => setText(copied, await copyInstallLink(controller.getState().handoff.url)), { signal })
  close.addEventListener("click", () => sheet.close(), { signal })
  sheet.addEventListener("close", () => { if (!button.hidden) button.focus() }, { signal })
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close() }, { signal })
  const unsubscribe = controller.subscribe(render)
  render()
  return () => { ac.abort(); unsubscribe(); delete root.dataset.installBound }
}
