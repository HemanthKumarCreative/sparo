# Sparo redesign summary

## Delivered

- Redesigned `/` and `/welcome` around original route artwork, product previews, a guided walkthrough and clear entry points.
- Reworked `/app` into a responsive workspace with desktop navigation and mobile tabs. Refined sign in, onboarding, planning, matches, rides, profile, share views and recovery states.
- Built `/install` with device and browser selection, step navigation, a local QR code and a native prompt when the browser offers one.
- Consolidated semantic tokens and shared controls. Added original SVG artwork, local preview images, app icons and reduced motion behavior.
- Public content renders on the server and loads its walkthrough separately. Workspace styles load with the workspace. The public page has its own search metadata.
- Error and missing page views use the public controls, keeping workspace styles off the public page.
- Restored reachable schedule publishing, live pool cancellation, rider reporting and trip feedback. Chat evidence is opt in. Travel prompts now appear only in the visible Route section.

## Follow-up improvements

- Kept both pins editable even when the map is disabled. Added service-checked coordinate entry and optional names for meeting points. Road snapping leaves the selected points intact.
- Protected draft changes with explicit conflict choices and serialized writes. Restored a recoverable state for profile, trip and ride reads. An interrupted join retains its original command while the user changes screens.
- Moved setup controls and map labels out of overlays, gave the desktop overview room for trip and rider details, and aligned co-rider names across chat, fare and reporting.
- Reused the rider workspace, link parser, stop controls and installation provider. An install dismissal persists for the tab. The offline retry reopens the requested link.

## Visual comparison

| Screen | Before | After |
| --- | --- | --- |
| Desktop landing page | [Original](screenshots/before-desktop-marketing.png) | [Redesign](screenshots/after-desktop-marketing.png) |
| Phone onboarding | [Original](screenshots/before-mobile-onboarding.png) | [Redesign](screenshots/after-mobile-onboarding.png) |
| Tablet onboarding | [Original](screenshots/before-tablet-onboarding.png) | [Redesign](screenshots/after-tablet-onboarding.png) |
| Phone planner | [Original](screenshots/before-mobile-plan.png) | [Redesign](screenshots/after-mobile-plan.png) |
| My rides | [Original](screenshots/before-mobile-rides.png) | [Redesign](screenshots/after-mobile-rides.png) |
| Profile | [Original](screenshots/before-mobile-profile.png) | [Redesign](screenshots/after-mobile-profile.png) |

Additional views include [ride setup](screenshots/after-mobile-setup.png), [matches](screenshots/after-mobile-matches.png), [desktop ride details](screenshots/after-desktop-ride.png), [phone ride details](screenshots/after-mobile-ride.png), [the family view](screenshots/after-family-share.png) and [the install guide](screenshots/production-mobile-install.png).

## Preserved behavior

The web app continues to use the existing API contracts, permissions, matching, fare calculations and authentication. The API codebase was unchanged. Public sharing remains read only and approximate. Demo fixtures are used for browser checks only.

See [Feature inventory](FEATURE-INVENTORY.md) and [Route coverage](ROUTE-COVERAGE.md) for supported actions and boundaries. The API does not currently enforce phone verification in matching or support men-only matching. The UI explains unavailable options.

## Evidence

- [Before and after screenshots](screenshots/)
- [Design system](DESIGN-SYSTEM.md) and [design direction](DESIGN-DIRECTION.md)
- [Test results](TEST-REPORT.md) and [accessibility review](ACCESSIBILITY-REPORT.md)
- [Performance measurements](PERFORMANCE-REPORT.md) and [PWA behavior](PWA-INSTALLATION.md)
- [Production mobile simulation](evidence/lighthouse-mobile-simulated.json), [throttled mobile run](evidence/lighthouse-mobile.json) and [PWA validation](evidence/pwa-browser.json)
- [Tools actually used](TOOL-INVENTORY.md)

The production build, 18 web unit tests and 2 API unit tests passed. Chrome passed 28 browser checks; Edge passed 26 and skipped 2 Chrome snapshot tests. Mobile Lighthouse scored 99 with simulated throttling and 84 with DevTools throttling; the latter falls short of the 95 target. See the performance report for the measured metrics.

## Remaining verification

Physical installation, standalone launch, screen reader and touch testing remain necessary. Firefox and WebKit could not launch under the Windows host restrictions. Live API, SMS, routing, geocoding and payment provider integrations were not exercised. The demonstration map uses public tiles. A potential API validation problem with more than five successful matches remains documented in the feature inventory. No deployment was performed.
