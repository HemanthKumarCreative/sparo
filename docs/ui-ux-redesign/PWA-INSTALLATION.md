# PWA installation

## Experience

The public navigation, sign in, workspace navigation and profile link to `/install`. A contextual prompt appears only when the browser supplies `beforeinstallprompt`. Both “Not now” and an explicit dismissal of the native prompt suppress the contextual offer for the tab session. An explicit visit to the guide may use a new browser event. The prompt runs only after a click. Acceptance means a request was made. Only `appinstalled` or standalone display is treated as an installed signal.

The guide supports automatic detection and manual selection for Android Chrome, Edge, Samsung Internet and other browsers; iPhone and iPad Safari; iOS Chrome and other browsers; desktop Chrome, Edge and Safari; and in-app or unsupported browsers. Browser menus vary by version and device. The guide includes progress, previous/next, replay, an overview, swipe navigation, troubleshooting and a browser link.

A keyboard skip link moves directly to the guide. The device menu supports keyboard type-ahead, arrow navigation and Enter. The selected choice can wrap at small widths. If the browser refuses clipboard access, the guide selects its URL so the rider can copy it manually.

The guide remembers the device selection and clamped step number in session storage. If storage is unavailable, navigation still works in memory. An installed event takes priority over pending prompt outcomes and later offers. The iOS illustrations distinguish Share, Add to Home Screen, the optional Open as Web App switch and Add. Desktop illustrations end at the app list or Dock.

The QR is generated locally from the current origin and `/install` only. Query strings, fragments and account data are excluded.

## Technical behavior

- Manifest identity and scope are `/`; start URL is `/app`. The manifest includes 192px and 512px icons, a maskable icon and a vector icon. The layout supplies an Apple touch icon.
- The service worker runs in production on secure origins or localhost. It uses the versioned `sparo-shell-v3` cache for the offline page and listed local icons. Navigations use the network and fall back to the offline page; API and socket traffic are never cached.
- A waiting worker offers an explicit update and reload action. The initiating tab reloads after the new worker takes control. Other tabs clear the update notice without automatically reloading. Bump the cache version when changing cached assets.
- The workspace reports browser offline status. Requests are not automatically replayed on reconnect; uncertain mutations retain their command key for an explicit retry.
- Offline navigation shows a connection notice with a retry button. The retry reloads the same URL, including a share path or query. No live ride data appears on the offline page.

Production validation used a persistent Chromium profile. The [browser evidence](evidence/pwa-browser.json) records manifest values, decoded icon sizes and the static cache allowlist. Chromium reported no installability errors. A 320px offline viewport displayed the connection notice for a family URL. Retrying the guide restored `/install?source=retry` and left the cache unchanged.

A test update using a versioned service worker URL appeared in three tabs. Pressing Enter on “Later” dismissed the notice in two of them, including the static `/welcome` page. Only the requesting tab reloaded, preserving its URL. Both actions in the [320 × 480 update notice](screenshots/production-mobile-update.png) are 48px tall. The local production check traverses all 59 steps across 12 device and browser guides at each of two sizes.

The automated prompt, swipe and iOS standalone tests supply browser events. They cannot confirm the OS installation sheet. On real devices, check the actual Safari share sheet, the Open as Web App switch where offered, Chrome and Edge install prompts, Samsung Internet shortcuts, iPad multitasking, a standalone cold launch and recovery after network changes.

## Browser guidance

Instructions were checked against these sources; menu labels may differ:

- [Chrome on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid) and [desktop](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DDesktop)
- [Chrome on iOS](https://support.google.com/chrome/answer/15085120?co=GENIE.Platform%3DiOS)
- [Apple: add a website to the iPhone Home Screen](https://support.apple.com/guide/iphone/bookmark-favorite-webpages-iph42ab2f3a7/ios)
- [Microsoft Edge on desktop](https://support.microsoft.com/en-us/edge/install-manage-or-uninstall-apps-in-microsoft-edge) and [PWA support](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps-chromium/)
- [Apple: add a web app to the Dock](https://support.apple.com/en-gb/104996)
- [Firefox on Android](https://support.mozilla.org/en-US/kb/add-website-shortcut-your-home-screen-android)

Samsung Internet and other Android browsers may create shortcuts rather than installed apps. If the option is absent, the guide directs users to Chrome. Physical device installation, OS menu labels and standalone launch still need device testing.
