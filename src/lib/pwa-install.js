/** @typedef {"ios-safari"|"ios-other"|"in-app"|"desktop-safari"|"chromium"|"unsupported"} InstallPath */
/** @type {Record<InstallPath,{title:string,steps:string[]}>} */
export const installHelp = {
  "ios-safari": { title: "Add Savari to your Home Screen", steps: ["Tap Share. On some Safari layouts, open the Page Menu first.", "Tap Add to Home Screen.", "Tap Add. Leave Open as Web App on if it is shown."] },
  "ios-other": { title: "Open Savari in Safari", steps: ["Open this page in Safari.", "Tap Share, then Add to Home Screen.", "Tap Add."] },
  "in-app": { title: "Open Savari in a full browser", steps: ["Open the browser menu.", "Open this page in Safari or Chrome.", "Return here and tap Install Savari."] },
  "desktop-safari": { title: "Add Savari to the Dock", steps: ["Choose File, then Add to Dock. You can also use Share, then Add to Dock.", "Confirm the name Savari."] },
  chromium: { title: "Install Savari from this browser", steps: ["Open the browser menu.", "Choose Install Savari or Install app.", "Confirm the prompt if the browser shows one."] },
  unsupported: { title: "Continue in this browser", steps: ["You can keep using Savari here without installing it.", "To install later, open Savari in Chrome, Edge, or Safari."] },
}

/** @param {string} ua @param {string} platform @param {number} touch @returns {InstallPath} */
export function detectInstallPath(ua, platform, touch) {
  if (/FBAN|FBAV|Instagram|\bLine\/|; wv\)|WebView|Snapchat|TikTok/i.test(ua)) return "in-app"
  const ipad = /iPad/i.test(ua) || (platform === "MacIntel" && touch > 1)
  if (ipad || /iPhone|iPod/i.test(ua)) return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) || !/Safari/i.test(ua) ? "ios-other" : "ios-safari"
  if (/Android/i.test(ua) || /Edg\//i.test(ua) || (/Chrome|Chromium/i.test(ua) && !/OPR/i.test(ua))) return "chromium"
  if (/Mac/i.test(platform) && /Safari/i.test(ua) && !/Firefox/i.test(ua)) return "desktop-safari"
  return "unsupported"
}

const standalone = () => matchMedia("(display-mode: standalone)").matches || Boolean(/** @type {Navigator & { standalone?: boolean }} */ (navigator).standalone)

/** @param {ParentNode | null} root */
export function bindInstall(root) {
  if (!(root instanceof HTMLElement) || root.dataset.installBound === "1") return
  const button = root.querySelector("[data-install-button]")
  const status = root.querySelector("[data-install-status]")
  const sheet = root.querySelector("[data-install-sheet]")
  const title = root.querySelector("[data-install-sheet-title]")
  const steps = root.querySelector("[data-install-sheet-steps]")
  const close = root.querySelector("[data-install-sheet-close]")
  if (!(button instanceof HTMLButtonElement) || !(sheet instanceof HTMLDialogElement)) return
  root.dataset.installBound = "1"
  const ac = new AbortController()
  const { signal } = ac
  /** @type {(Event & { prompt: () => Promise<void>, userChoice: Promise<{ outcome: string }> }) | null} */
  let promptEvent = null
  let installed = standalone()
  const setStatus = (text) => { if (status instanceof HTMLElement) { status.hidden = !text; status.textContent = text } }
  const hideInstall = () => { button.hidden = true; if (sheet.open) sheet.close() }
  const openSheet = () => {
    const help = installHelp[detectInstallPath(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)]
    if (title) title.textContent = help.title
    if (steps) steps.replaceChildren(...help.steps.map((step) => Object.assign(document.createElement("li"), { textContent: step })))
    if (!sheet.open) sheet.showModal()
    if (close instanceof HTMLElement) close.focus()
  }
  const syncInstalled = () => { installed = standalone(); if (installed) { hideInstall(); setStatus("Savari is running as an installed app.") } }
  if (installed) syncInstalled()
  addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); if (!installed) promptEvent = /** @type {typeof promptEvent} */ (event) }, { signal })
  addEventListener("appinstalled", () => { installed = true; promptEvent = null; hideInstall(); setStatus("Your browser reported that Savari was installed.") }, { signal })
  matchMedia("(display-mode: standalone)").addEventListener("change", syncInstalled, { signal })
  button.addEventListener("click", async () => {
    if (installed) return
    if (!promptEvent) return openSheet()
    const current = promptEvent
    promptEvent = null
    try {
      await current.prompt()
      const choice = await current.userChoice
      if (installed) return
      if (choice.outcome === "accepted") return setStatus("Installation was requested. Check your device for the Savari icon.")
      setStatus("Installation was dismissed. Follow the steps for this browser.")
      openSheet()
    } catch {
      setStatus("The browser prompt is unavailable. Follow the steps for this browser.")
      openSheet()
    }
  }, { signal })
  close?.addEventListener("click", () => sheet.close(), { signal })
  sheet.addEventListener("close", () => button.focus(), { signal })
  sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close() }, { signal })
  return () => { ac.abort(); delete root.dataset.installBound }
}
