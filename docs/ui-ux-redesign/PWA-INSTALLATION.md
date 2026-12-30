# PWA installation

## Experience

The marketing installation section and the rider profile both offer **Install Savari**. The marketing header **Install** link scrolls to that section. There is no separate guide page or Install guide navigation item. Old `/install` links redirect to `/app`.

**Install Savari** uses the most direct install the browser offers, and only after a click:

1. A captured `beforeinstallprompt` event.
2. `navigator.install()` where the browser supports it (desktop Chromium 158 and later).
3. A short sheet with the steps for the detected browser. If a prompt arrives while the sheet is open, the sheet adds **Install now**.

A contextual offer appears only when a direct install is available. **Not now** suppresses that offer for the tab session. Cancelling the browser prompt closes it quietly, keeps the button and also suppresses the offer. Acceptance hides the button and explains that the icon can take a few moments, because Android reports the install before packaging finishes. An error opens the sheet.

| Browser | Result |
| --- | --- |
| Chrome on Android | Installed app. Steps name More, Install and create shortcut, then Install. |
| Samsung Internet on Samsung devices, or when the model is unknown | Installed app. |
| Other Android browsers | **Open in Chrome** and **Copy link**, with **Add a shortcut instead** second. |
| In-app browsers | Open in Chrome on Android, or steps for Safari on iOS. |
| iOS and iPadOS | Add to Home Screen steps for the current browser. iOS has no install API. |
| Desktop Chromium | Installed app. |
| Mac Safari | Add to Dock steps. |
| Other desktop browsers | Suggests Chrome, Edge or Safari. |
| Insecure origin | Explains that installing needs HTTPS. |

The handoff to Chrome always opens `/app`, so ride and share details are never carried over. The sheet has at most three steps, closes with Escape or Close, and returns focus to the Install button.

## Technical behavior

- Manifest identity and scope are `/`; start URL is `/app`. The manifest includes 192px and 512px icons, a maskable icon and a vector icon. The layout supplies an Apple touch icon. Keep `id` and `start_url` stable so existing installs stay valid.
- An inline script in `<head>` captures `beforeinstallprompt` and `appinstalled` before hydration. One controller in `src/lib/pwa-install.js` serves both the rider app and the marketing pages.
- The manifest lists itself under `related_applications` with platform `webapp`. When `getInstalledRelatedApps()` finds Savari from a browser tab, the button is replaced by an installed message, plus **Open app** where `navigator.install()` exists. Nothing about installation is stored.
- The service worker runs in production on secure origins or localhost. It uses the versioned `savari-shell-v1` cache for the offline page and listed local icons. Navigations use the network and fall back to the offline page; API and socket traffic are never cached.
- A waiting worker offers an explicit update and reload action. The initiating tab reloads after the new worker takes control. Other tabs clear the update notice without automatically reloading. Bump the cache version when changing cached assets.
- The workspace reports browser offline status. Requests are not automatically replayed on reconnect; uncertain mutations retain their command key for an explicit retry.
- Offline navigation shows a connection notice with a retry button. The retry reloads the same URL, including a share path or query. No live ride data appears on the offline page.
- `/welcome` keeps runtime JavaScript off in production and binds Install from the checked-in `src/lib/pwa-install.js` module. Desktop `/` hydrates the same marketing markup and binds Install on the client.

Production validation used a persistent Chromium profile. The [browser evidence](evidence/pwa-browser.json) records manifest values, decoded icon sizes and the static cache allowlist. Chromium reported no installability errors. A 320px offline viewport displayed the connection notice for a family URL. Retrying `/app?source=retry` restored that URL and left the cache unchanged.

The automated prompt and iOS standalone tests supply browser events. They cannot confirm the OS installation sheet. On real devices, check the actual Safari share sheet, the Open as Web App switch where offered, Chrome and Edge install prompts, Samsung Internet shortcuts, iPad multitasking, a standalone cold launch and recovery after network changes.

## Browser guidance

Instructions were checked against these sources; menu labels may differ:

- [Chrome on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid) and [desktop](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DDesktop)
- [Chrome on iOS](https://support.google.com/chrome/answer/15085120?co=GENIE.Platform%3DiOS)
- [Apple: add a website to the iPhone Home Screen](https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios)
- [Microsoft Edge on desktop](https://support.microsoft.com/en-us/edge/install-manage-or-uninstall-apps-in-microsoft-edge) and [PWA support](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps-chromium/)
- [Apple: add a web app to the Dock](https://support.apple.com/en-gb/104996)
- [Firefox on Android](https://support.mozilla.org/en-US/kb/add-website-shortcut-your-home-screen-android)

- [Web Install API](https://developer.chrome.com/docs/modern-web-guidance/guides/pwa/install-web-app) and [detecting an installed PWA](https://web.dev/articles/get-installed-related-apps)

On Android only Chrome with Google Play services, and Samsung Internet on Samsung devices, create an installed app. Chrome also falls back to a shortcut when Google's packaging service is unavailable, which the site cannot control. Some browsers ignore the `intent://` link to Chrome, so **Copy link** is always offered.

To check a real Android install, remove any old shortcut, install from Chrome, and confirm Savari appears in Settings, Apps and at `about://webapks`. Physical device installation, OS menu labels and standalone launch still need device testing.
