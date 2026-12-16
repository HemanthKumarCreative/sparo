# Test report

## Commands and scope

| Check | Result |
| --- | --- |
| Web typecheck | Passed |
| Web unit tests | 19 passed in 4 files |
| API typecheck and build | Passed. API working tree unchanged |
| API unit tests | 2 passed |
| Token contrast | 17 representative pairs passed |
| Web production build | Passed with demo mode disabled |
| Web and API dependency checks | Passed |
| Lint | Neither repository defines a lint command or configuration |
| Chrome browser suite | 40 passed, including visual comparisons |
| Edge browser suite | 38 passed, 2 Chrome snapshot tests skipped |
| Final public layout and install recheck | 11 targeted Chrome checks after adjusting headline spacing, responsive image sizes and the browser label |
| Local HTTP integration | 10 passed in Chrome with the real HTTP client and controlled local responses |
| Production PWA validation | Passed in a persistent Chrome profile. See [PWA evidence](evidence/pwa-browser.json) |

[Browser evidence](evidence/browser-results.json) includes individual outcomes. The final Chrome and Edge suites used two workers. Visual baselines use Windows Chrome. Edge skips those comparisons.

The browser suite uses the local demo adapter. It covers entry points, onboarding, location confirmation, live matching, join and host review, creation, cancellation, cab coordination, chat, fare, scheduled publishing and cancellation, offline retry, family sharing and the install guide. It checks public, app and share accessibility and runs three visual comparisons against Windows Chrome baselines. Responsive checks cover 18 widths from 320 to 2560px plus landscape.

The ten HTTP checks run with the demo switch and map renderer disabled. They cover recovery of a saved session, both choices for a conflicting draft, write serialization, the original requested pin after road snapping, a rejected and an interrupted join, reloading rides, manual coordinates and map-free editing, service-area refusal, and draft restore and clearing. All requests use local fixtures. No backend database is involved.

## Reproduction

Run commands from `costride-web` with dependencies installed. The demo browser runner uses port 3187 and the HTTP suite uses port 3189. Run the two servers sequentially because both use the same Next development directory.

```powershell
pnpm typecheck
pnpm test:unit
node scripts/check-color-contrast.mjs
$env:SPARO_BROWSER = "chrome"
pnpm test:e2e --workers=2 --reporter=list
$env:SPARO_BROWSER = "edge"
pnpm test:e2e --workers=2 --reporter=list
$env:SPARO_BROWSER = "chrome"
pnpm test:integration --reporter=list
$env:NEXT_PUBLIC_DEMO_MODE = "false"
pnpm build
pnpm exec next start --hostname 127.0.0.1 --port 3188
```

With that production server running, run `node scripts/validate-production-pages.mjs` and `node scripts/validate-production-pwa.mjs` from a second shell. Recreate demo screenshots only when intentionally updating evidence, with `SPARO_CAPTURE=after` in the Chrome suite. Regenerate walkthrough images using `node scripts/generate-product-previews.mjs` before building.

## Production checks

[Production page evidence](evidence/production-pages.json) covers the public entry points, desktop invite, pool and request parameters, walkthrough controls, FAQ keyboard operation, in-page targets, automatic guide selection and every manual tutorial on desktop and emulated mobile. These checks use a local optimized build with demo data disabled.

## Browser limits

Chrome and Edge ran on Windows with viewport emulation. Playwright downloaded Firefox and WebKit, but the host application control policy blocked Firefox and WebKit could not launch (`spawn UNKNOWN`). No policy bypass was attempted. The configuration supports `SPARO_BROWSER=firefox` or `webkit` on a compatible host. No physical device or native installation was tested.

## Follow-up findings

- A desktop invite assertion reached the workspace loading state and timed out in one Chrome run. The check now waits for the separately compiled workspace to finish opening, then verifies the sign-in view. The production page script checks all three ride link types.

- The first follow-up Chrome run flagged the redesigned installation image. Inspecting the difference showed that scrolling to the controls could hide the step title. Navigation now brings the instruction into view. The installation baseline was updated after review. A later typography pass also refreshed the public hero baseline. The onboarding baseline stayed intact.
- A new stop name appeared in both the active Overview and the hidden Route panel. The regression assertion now looks inside the selected tab panel. The family creation and revocation check also covers the attachment menu after cab confirmation.
- A one-request failure injection sometimes hit an earlier refresh. The HTTP fixture now keeps the endpoint unavailable until the rider sees the retry action.
- Phone and desktop screenshots revealed a covered marker and unused space in ride details. Edited stops now sit above the map, and wide ride overviews show the participants beside the trip.
- The API source review found a possible result-count validation issue. See [feature boundaries](FEATURE-INVENTORY.md#boundaries-confirmed-in-source). Production-scale matching was not exercised.

## Issues found and resolved

- Axe found visible step numbers and route labels missing from accessible names. The controls now expose their visible labels.
- A map covered match results on mobile. Results now scroll in normal flow.
- The schedule publisher and live pool cancellation had no reachable entry point. The existing API actions are now available when eligible.
- A schedule review could clear the draft when opening My rides. Only successful publishing clears it now.
- Demo cab confirmation now reflects the entered details instead of a fixed sample.
- A journey prompt could open in a hidden tab and block navigation. Check-ins now open while Route is selected, and a successful action reloads travel state.
- Reporting and feedback are reachable from ride details. Chat evidence is opt in.
- The browser runner now uses its own port and refuses to reuse an existing server, preventing tests from reaching another local application.
- The original install screenshot included a server address that could vary across machines.
- Visual comparison hides the guide URL text after checking its value, so the local origin can vary. Repeated visual checks passed.
- Consecutive journey prompts could race with a refresh. The update now finishes before the next prompt is enabled; three repeated coordination runs passed.
- Lighthouse identified a missing favicon and a public page excluded from indexing. A generated favicon and public page metadata address both findings. Private routes retain their existing indexing restrictions.
- Global error pages pulled workspace styles into the public page. They now use public styles; a new browser check verifies the missing page recovery link.

Screenshots in `screenshots/` use local demo data and public map tiles. No production rides, messages or payments were created. API tests do not exercise a live database, SMS provider, routing service or payment provider.
