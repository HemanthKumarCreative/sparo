# Test report

## Welcome page performance follow-up, 18–19 December

The optimized build passed the typecheck, 27 web unit tests and 17 contrast checks. All [nine focused Windows Chrome tests](evidence/welcome-tests.json) passed on 19 December. They covered accessibility, responsive layouts, entry points, onboarding, the public walkthrough, missing pages, ride links and desktop and mobile visual comparisons. They ran with one worker and the local demo adapter.

The [production checks](evidence/production-pages.json) used the Windows build with demo mode disabled and Playwright Chromium on Ubuntu under WSL2. The page loaded the walkthrough and update controls in a single 2,538-byte script. No external page scripts were requested. Both desktop and phone profiles completed 59 steps across 12 guide choices. The [PWA test](evidence/pwa-browser.json) checked offline recovery, keyboard dismissal of an update on `/welcome` and reload behavior across three tabs.

Both mobile profiles reached a median Lighthouse score of 99. The [performance report](PERFORMANCE-REPORT.md) records the six individual scores, desktop result and earlier test conditions. The [production screenshot comparisons](evidence/welcome-comparison.json) record the 15 before-and-after views and repeated captures.

## Earlier redesign checks

The full Chrome, Edge, API and HTTP results below predate the static welcome page. The follow-up above lists the checks repeated for this change.

| Check | Result |
| --- | --- |
| Web typecheck | Passed |
| Web unit tests | 27 passed in 6 files |
| API typecheck and build | Passed. Seven existing API changes preserved |
| API unit tests | 3 passed |
| Token contrast | 17 representative pairs passed |
| Web production build | Passed with demo mode disabled |
| Web and API dependency checks | Passed |
| Lint | Neither repository defines a lint command or configuration |
| Chrome browser suite | 43 passed, including visual comparisons |
| Edge browser suite | 37 passed initially, 4 passed on rerun, 2 Chrome snapshot tests skipped |
| Local HTTP integration | 12 passed in Chrome with the real HTTP client and controlled local responses |
| Production PWA validation | Passed in a persistent Chrome profile. The follow-up used Chromium. |

[Browser evidence](evidence/browser-results.json) records the full Chrome and Edge runs with two workers. [Focused results](evidence/ride-reruns.json) pair each Edge timeout with its rerun and record the two additional Chrome checks. Visual baselines use Windows Chrome. Edge skips those comparisons. The [earlier host reruns](evidence/host-results.json) remain as historical evidence. The full suites include the extended checks.

The browser suite uses the local demo adapter. It covers entry points, onboarding, location confirmation, live matching, join and host review, creation, cancellation, cab coordination, chat, fare, scheduled publishing and cancellation, offline retry, family sharing and the install guide. It checks public, app and share accessibility and runs three visual comparisons against Windows Chrome baselines. Responsive checks cover 18 widths from 320 to 2560px plus landscape.

The twelve HTTP checks run with the demo switch and map renderer disabled. They cover recovery of a saved session, both choices for a conflicting draft, write serialization, the original requested pin after road snapping, a rejected and an interrupted join, reloading rides, manual coordinates and map-free editing, service-area refusal, draft restore and clearing, route changes, and settlement and privacy actions on a completed ride. All requests use local fixtures. No backend database is involved.

## Mobile regression review on 18 December

- Edge first timed out during setup or cleanup of the scheduled trip, landscape sign-in, 375 × 740 ride setup and missing-page tests. Each passed on the same build of the UI with one worker and a 90-second runner timeout. No assertions were removed. The total counts each scenario once. To repeat after a failed Edge run, keep the browser selection and run `pnpm test:e2e --last-failed --workers=1 --timeout=90000 --trace=off --reporter=list` before another suite overwrites the last-run file.
- A desktop check showed the hover target for cancelling a pool spanning the entire overview. The action now fits its label from 768px up. Chrome repeated the ride creation and keyboard cancellation tests after the adjustment, including rotation. [Inspect the desktop overview](screenshots/after-desktop-ride.png).
- The [mobile walkthrough](MOBILE-REVIEW.md) covers 46 states. Two tests exercise the destination, pickup, map controls, time, seats, luggage, preferences, match choices and disclosure at 320 × 640 and 375 × 740. The taller profile also checks that both confirmation actions fit. Tests check the initial position of controls by hit testing before Playwright can scroll them into view.
- The second mobile pass added checks for booking responsibility, cab details and the emergency action at 320 × 690. The same test checks submission of the two-rider fare at 320 × 640. It opens trip details, confirms the rider list and pickup window, then checks reporting and feedback separately. The profile accessibility test opens the trust summary by keyboard and checks that the heading, rider status and refresh button fit on a 320 × 640 screen.
- The public walkthrough now appears directly below the desktop hero. The desktop reference was updated after checking the change at the bottom of the screenshot. The mobile onboarding and installation comparisons kept their existing references.
- Repeated booking checks exposed a tap during the ride refresh after a host accepted a request. The interface now disables dependent actions during the decision. The host test continues directly to cab entry after accepting. The short-screen review also found clipped fare actions at 320 × 690. The dialog now keeps the actions in view while the body scrolls. After that adjustment [three focused tests](evidence/mobile-results.json) passed again in Chrome and Edge. Those reruns do not add to the full-suite totals.
- A demo response dropped optional charges and used a fixed half share. The coordination test now checks the unequal split of a ₹600 fare before and after submission. Scheduled match tests check that a valid match appears and editing hides competing actions.
- Three unit cases cover a same-day pickup, midnight in the pickup zone and a repeated hour when clocks go back. The Windows Chrome reference images for entry and guide screens were reviewed and updated.
- For an uncertain join, the integration test previously expected a visible Back button. The review panel hides setup controls. The test now verifies that Back remains disabled and hidden, the review cannot be dismissed or searched again, and the same request and key are used for the retry.
- The earlier [public page reruns](evidence/public-results.json) check icon changes, responsive layouts, keyboard and accessibility issues, public entry, missing pages and Chrome visual comparisons after moving walkthrough icons to the server. Chrome passed 11 cases. Edge passed nine and skipped the two Chrome-only comparisons.
- The API results below and in the table carry forward from the previous pass. This mobile pass left the backend unchanged.

## Dec 17 regression review

- The browser runner now exercises displayed Radix comboboxes by their accessible names. The old native select calls had stopped checking device choices, scheduled departure, family link scope, reports and feedback. The fare test uses the current rupee label. The departure picker test checks for a single chevron and no background arrow.
- A 320px host flow verifies cab details, copying and revoking a family link with a mocked clipboard, a landscape rotation, chat, fare revision, extra charge entry, reporting, trip check-ins and feedback. The production guide script checks the 12 visible device choices plus automatic detection. It exercised 59 manual steps on desktop and another 59 with the iPhone 13 profile.
- With both a draft and a join operation offline, two alerts can describe the failed network requests. The join assertion now targets its complete message.
- Manual pin and pickup window tests cover two invalid fields, linked focus and preserved input. Schedule editing checks invalid luggage and flight text and discarding edits.
- Five server-rendering tests cover status-only, expired, revoked, unavailable and failed sharing responses. A mocked fetch verifies that the server requests fresh data. Inactive link checks assert that neither the previous rider name nor the token appears in the result.
- The completed ride fixture exercises settlement failure, retry and dispute cancellation. It checks that a failed block can be retried without repeating the report, and checks profile refresh, unblocking and safe cancellation of account deletion. No payment or deletion request is sent.
- The host checks cover declining a join request before cancelling an unmatched listing, then accepting a rider in a separate pool. On a 320px phone, “Stay in pool” has initial focus, dismissal restores the opener, and confirmed departure returns to My rides. The host actions are local demo operations.
- A replacement route fixture initially expected the planner. The app opens My rides for the active pool. The corrected test follows that entry point, proposes a route, checks both decisions are disabled while the route is unavailable, refreshes the data and accepts the proposal. The fixture controls the other members. It does not model a live multi-user vote.
- Earlier launch attempts hit host restrictions for Firefox and WebKit. A fresh Playwright launch probe timed out for both engines.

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

With that production server running, use a second shell for the production scripts. They use installed Chrome by default. Set `SPARO_BROWSER=chromium` in that shell to use Playwright Chromium as in the final audit. Run `node scripts/validate-production-pages.mjs` and `node scripts/validate-production-pwa.mjs` in sequence. Run `node scripts/measure-public-page.mjs` after the other checks finish for the Lighthouse measurements. Recreate demo screenshots only when intentionally updating evidence, with `SPARO_CAPTURE=after` in the Chrome suite. Regenerate walkthrough images using `node scripts/generate-product-previews.mjs` before building.

## Production checks

[Production page evidence](evidence/production-pages.json) covers the public entry points, desktop invite, pool and request parameters, walkthrough controls, FAQ keyboard operation, in-page targets, automatic guide selection and every manual tutorial on desktop and emulated mobile. These checks use a local optimized build with demo data disabled. The [320px update notice](screenshots/production-mobile-update.png) fits both actions on one row. Both controls measured 48px tall and remained in view at 320 × 480. A second tab dismissed the notice with Enter and stayed open when the first tab updated.

## Browser limits

Chrome and Edge ran on Windows with viewport emulation. Playwright downloaded Firefox and WebKit, but the host application control policy blocked Firefox and WebKit could not launch (`spawn UNKNOWN`). No policy bypass was attempted. The configuration supports `SPARO_BROWSER=firefox` or `webkit` on a compatible host. No physical device or native installation was tested.

## Follow-up findings

- A desktop invite assertion reached the workspace loading state and timed out in one Chrome run. The check now waits for the separately compiled workspace to finish opening, then verifies the sign-in view. The production page script checks all three ride link types.
- The first follow-up Chrome run flagged the redesigned installation image. Inspecting the difference showed that scrolling to the controls could hide the step title. Navigation now brings the instruction into view. The installation baseline was updated after review. A later typography pass also refreshed the public hero baseline. At that stage the onboarding baseline stayed intact. The Dec 17 review refreshed all three after inspecting the current vehicle mark, progress copy and guide control.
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
