export type GuideFocus = "address" | "menu" | "share" | "option" | "home"
export type GuideStep = { title: string; body: string; focus: GuideFocus }
type Guide = { label: string; device: string; browser: string; steps: GuideStep[] }

const open = (browser: string): GuideStep => ({
  title: `Open Sparo in ${browser}`,
  body: "Open the Sparo app link in this browser. Keep this guide open if you want to follow the remaining steps.",
  focus: "address",
})
const finish = (where: string): GuideStep => ({
  title: `Open Sparo from ${where}`,
  body: "Look for the Sparo icon. If it does not appear, return to the browser and check the installation options.",
  focus: "home",
})
const ios = (browser: string, safari: boolean): GuideStep[] => [
  open(browser),
  { title: "Open the Share menu", body: safari ? "Tap Share. In some Safari layouts, open the Page Menu first, then tap Share." : "Tap Share in the browser toolbar. If the option is missing, open the app link in Safari.", focus: "share" },
  { title: "Choose Add to Home Screen", body: "Scroll through the share options. If needed, use Edit Actions to find Add to Home Screen.", focus: "option" },
  { title: "Review the app options", body: "Leave Open as Web App on if the switch is shown. Check the name Sparo.", focus: "option" },
  { title: "Tap Add", body: "Confirm Add in the system sheet. Browser and system labels can vary by version.", focus: "option" },
  finish("your Home Screen"),
]
const android = (browser: string, action: string, fallback: string): GuideStep[] => [
  open(browser),
  { title: "Open the browser menu", body: "Tap the browser menu near the address bar or toolbar.", focus: "menu" },
  { title: "Find the install option", body: action + " " + fallback, focus: "option" },
  { title: "Confirm in the browser", body: "Follow the browser’s instructions if it offers an install or shortcut confirmation.", focus: "option" },
  finish("your Home Screen"),
]
const desktop = (browser: string, action: string): GuideStep[] => [
  open(browser),
  { title: "Find the app command", body: action, focus: browser === "Safari" ? "share" : "menu" },
  { title: "Confirm the name", body: "Follow the browser’s prompt and confirm the name Sparo if requested.", focus: "option" },
  finish("your app list or Dock"),
]

export const installGuides = {
  "android-chrome": { label: "Android · Chrome", device: "Android", browser: "Chrome", steps: android("Chrome", "Tap Install and create shortcut, then Install, if available.", "Some versions show Install app directly.") },
  "android-edge": { label: "Android · Edge", device: "Android", browser: "Edge", steps: android("Edge", "Look for Add to phone or Add to Home screen if your version offers it.", "This may create a shortcut. If no option appears, open Sparo in Chrome.") },
  "android-samsung": { label: "Android · Samsung Internet", device: "Android", browser: "Samsung Internet", steps: android("Samsung Internet", "Look for Add page to, then Home screen.", "If the option is missing, try Chrome.") },
  "android-other": { label: "Android · Other browser", device: "Android", browser: "Browser", steps: android("your browser", "Look for Install app or Add to Home Screen if available.", "Some browsers create a shortcut. Try Chrome if no option appears.") },
  "iphone-safari": { label: "iPhone · Safari", device: "iPhone", browser: "Safari", steps: ios("Safari", true) },
  "ipad-safari": { label: "iPad · Safari", device: "iPad", browser: "Safari", steps: ios("Safari", true) },
  "ios-chrome": { label: "iPhone or iPad · Chrome", device: "iOS", browser: "Chrome", steps: ios("Chrome", false) },
  "ios-other": { label: "iPhone or iPad · Other browser", device: "iOS", browser: "Browser", steps: ios("your browser", false) },
  "desktop-chrome": { label: "Desktop · Chrome", device: "Desktop", browser: "Chrome", steps: desktop("Chrome", "Open More, then Cast, save, and share → Install page as app. An install icon may also appear in the address bar.") },
  "desktop-edge": { label: "Desktop · Edge", device: "Desktop", browser: "Edge", steps: desktop("Edge", "Open Settings and more → More tools → Apps → Install this site as an app, if available.") },
  "desktop-safari": { label: "Mac · Safari", device: "Desktop", browser: "Safari", steps: desktop("Safari", "On macOS Sonoma 14 or later, choose File → Add to Dock, or use Share → Add to Dock.") },
  "unsupported": { label: "Other or in-app browser", device: "Browser", browser: "Browser", steps: [
    { title: "Open a full browser", body: "In an in-app browser, use its menu to open this page in Safari or Chrome if available.", focus: "menu" },
    { title: "Copy the guide link", body: "If there is no open-in-browser action, copy the guide link below and paste it into your browser.", focus: "address" },
    { title: "Continue in the browser", body: "You can use Sparo in a supported browser without installing it.", focus: "home" },
  ] },
} satisfies Record<string, Guide>

export type GuideId = keyof typeof installGuides

export function detectInstallGuide(ua: string, platform: string, touchPoints: number): GuideId {
  if (/FBAN|FBAV|Instagram|\bLine\/|; wv\)|WebView|Snapchat|TikTok/i.test(ua)) return "unsupported"
  const ipad = /iPad/i.test(ua) || (platform === "MacIntel" && touchPoints > 1)
  const iosDevice = ipad || /iPhone|iPod/i.test(ua)
  if (iosDevice) {
    if (/CriOS/i.test(ua)) return "ios-chrome"
    if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) return "ios-other"
    if (/Safari/i.test(ua)) return ipad ? "ipad-safari" : "iphone-safari"
    return "ios-other"
  }
  if (/Android/i.test(ua)) {
    if (/SamsungBrowser/i.test(ua)) return "android-samsung"
    if (/EdgA/i.test(ua)) return "android-edge"
    if (/Chrome/i.test(ua) && !/OPR/i.test(ua)) return "android-chrome"
    return "android-other"
  }
  if (/Edg\//i.test(ua)) return "desktop-edge"
  if (/Chrome|Chromium/i.test(ua) && !/OPR/i.test(ua)) return "desktop-chrome"
  if (/Mac/i.test(platform) && /Safari/i.test(ua) && !/Firefox/i.test(ua)) return "desktop-safari"
  return "unsupported"
}
