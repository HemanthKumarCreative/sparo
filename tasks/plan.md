# Implementation Plan: Install Savari as a real PWA

Status: implemented. Waiting on a real-device check after deploy.

## Overview

Make **Install Savari** open the browser's real install flow wherever one exists. Where a browser can only create a shortcut, offer Chrome first and keep the shortcut as a clearly labelled secondary option. Detect an existing install when someone returns in a browser tab.

Observed on Chrome for Android on the live HTTPS site. The manifest, icons and service worker are valid. In desktop Chrome, the rider app sometimes missed `beforeinstallprompt` because its listener starts after hydration. The cause on the physical phone is not confirmed yet.

## Agreed scope

- Browser PWA install only. No Play Store package or APK.
- Shortcut-only Android browsers: "Open in Chrome" first, shortcut second.
- Cancelling the browser prompt closes quietly and keeps the button.
- Button placement stays the same.
- Extra: detect an existing install from a browser tab.

## What a tap does

1. Shortcut-only Android browser: open the sheet with **Open in Chrome** and **Add a shortcut instead**.
2. A captured `beforeinstallprompt` exists: call `prompt()` directly in the click handler.
3. Otherwise, `navigator.install()` exists: call it with no arguments.
4. Otherwise: open the steps for that browser. If a prompt arrives while the sheet is open, show an **Install now** button in the sheet.

| Outcome | Result |
| --- | --- |
| Accepted | Hide the button and say the icon can take a few moments to appear. |
| Cancelled (`dismissed`, `AbortError`) | No sheet and no message. Keep the button and hide the "Not now" hint for the session. |
| Error | Open the steps for that browser. |

## Browser paths

| Path | Behaviour |
| --- | --- |
| Chrome on Android | Real install. Steps: More → Install and create shortcut → Install. |
| Samsung Internet on a Samsung device | Real install, with Samsung's own steps. |
| Other Android browsers (Firefox, Edge, Opera, Brave, Samsung Internet elsewhere) | Open in Chrome first, shortcut second. |
| Android in-app browsers | Open in Chrome. |
| iOS in-app browsers | Steps to open in Safari. |
| iOS Safari and other iOS browsers | Add to Home Screen steps from that browser's Share menu. |
| Desktop Chromium | Real install. |
| Mac Safari | Add to Dock steps. |
| Other desktop browsers | Suggest Chrome or Edge. |
| Insecure origin | Explain that installing needs the HTTPS site. |

## Architecture decisions

- Capture `beforeinstallprompt` and `appinstalled` with a small inline script in `<head>` (`src/app/layout.tsx` and `src/pages/_document.tsx`). The CSP already allows inline scripts.
- Keep one shared controller in `src/lib/pwa-install.js`. The React provider and the static `/welcome` page both use it. The file stays import-free because `/welcome` inlines it.
- Keep the newest event, including one that arrives during a dismissal. Drop the stale event after a back/forward cache restore.
- Prefer the captured event over `navigator.install()`, because `AbortError` can also mean the environment can't install. Feature-detect `navigator.install()` so Android picks it up if Chrome ships it there.
- Identify Android through `navigator.userAgentData.platform` as well as the user agent, to cover tablets and desktop mode. Identify Brave through `navigator.brave`.
- For Samsung Internet, read the device model from client hints. If the model is unknown, keep the direct install.
- The Chrome handoff is a real link to `intent://<host>/app#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=<encoded>;end`, plus **Copy link**. It always targets `/app` so no ride or share details are carried over. The sheet notes that signing in again is needed in Chrome.
- Add `related_applications: [{ platform: "webapp", url: "/manifest.webmanifest" }]` and leave `prefer_related_applications` unset. Chrome resolves this relative URL, so local, preview and production all work.
- When `getInstalledRelatedApps()` finds Savari, replace the button with "Savari is installed on this device." Where `navigator.install()` exists, also offer a button that opens the app. Errors or missing support leave the normal flow in place. Nothing is stored.
- Keep the manifest `id`, `start_url` and scope unchanged so existing installs stay valid.

## Task list

See `tasks/todo.md`.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The phone's shortcut has a different cause | High | Confirm what the phone shows. Verify on a real device after deploy. |
| Chrome falls back to a shortcut without Play services or when minting fails | Medium | Can't be controlled from the page. Document it. |
| Some browsers ignore `intent://` links | Medium | Always include Copy link. |
| User-agent detection misclassifies a browser | Medium | Unit-test real user agents. Keep the secondary option. |
| Desktop Chrome exposes `navigator.install()` in Playwright | Medium | Stub or remove it in each e2e case. |
| `getInstalledRelatedApps()` support is limited | Low | Treat it as an enhancement. |

## Open question

- After tapping Install Savari on the phone, did Savari's own instruction sheet appear, or did Chrome's dialog appear?
