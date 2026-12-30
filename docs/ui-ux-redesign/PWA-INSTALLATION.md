# PWA installation

## Experience

The marketing installation section and the rider profile both offer **Install Savari**. The marketing header **Install** link scrolls to that section. There is no separate guide page or Install guide navigation item. Old `/install` links redirect to `/app`.

A contextual prompt appears only when the browser supplies `beforeinstallprompt`. **Not now** suppresses that contextual offer for the tab session. The prompt runs only after a click. Acceptance means a request was made. Only `appinstalled` or standalone display is treated as an installed signal.

If the browser cannot show a system prompt, the same button opens a short sheet with the steps for the detected browser: iPhone or iPad Safari, other iOS browsers, in-app browsers, Mac Safari, Chromium without a prompt, or a browser that cannot install. The sheet has at most three steps, closes with Escape or Close, and returns focus to the Install button.

## Technical behavior

- Manifest identity and scope are `/`; start URL is `/app`. The manifest includes 192px and 512px icons, a maskable icon and a vector icon. The layout supplies an Apple touch icon.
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

Samsung Internet and other Android browsers may create shortcuts rather than installed apps. If the system prompt is absent, the sheet points to the browser install command. Physical device installation, OS menu labels and standalone launch still need device testing.
