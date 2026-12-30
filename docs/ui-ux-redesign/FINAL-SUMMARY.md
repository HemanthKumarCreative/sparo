# Savari redesign summary

## Delivered

- Redesigned `/` and `/welcome` around original route artwork, product previews, a guided walkthrough and clear entry points.
- Reworked `/app` into a responsive workspace with desktop navigation and mobile tabs. Refined sign in, onboarding, planning, matches, rides, profile, share views and recovery states.
- Built `/install` with device and browser selection, step navigation, a local QR code and a native prompt when the browser offers one.
- Consolidated semantic tokens and shared controls. Added original SVG artwork, local preview images, app icons and reduced motion behavior.
- The build renders `/welcome` as static HTML with its own search metadata. A small embedded script handles the walkthrough and app updates. Workspace styles load with the workspace.
- Error and missing page views use the public controls, keeping workspace styles off the public page.
- Restored reachable schedule publishing, live pool cancellation, rider reporting and trip feedback. Chat evidence is opt in. Travel prompts now appear only in the visible Route section.

## Follow-up improvements

- Kept both pins editable even when the map is disabled. Added service-checked coordinate entry and optional names for meeting points. Road snapping leaves the selected points intact.
- Protected draft changes with explicit conflict choices and serialized writes. Restored a recoverable state for profile, trip and ride reads. An interrupted join retains its original command while the user changes screens.
- Moved setup controls and map labels out of overlays, gave the desktop overview room for trip and rider details, and aligned co-rider names across chat, fare and reporting.
- Reused the rider workspace, link parser, stop controls and installation provider. An install dismissal persists for the tab. The offline retry reopens the requested link.

## Mobile review on 18 December

- Reduced repeated prompts on sign-in, made pin confirmation easier to reach and kept map controls clear of wrapped credits. At 375 × 740 the bottom of Request to join moved from y = 873 to y = 497.
- Kept consent and location sharing visible during review. Separated schedule editing from match actions, and prevented booking changes during a join decision.
- Put cab details, both stops and safety together. Kept the stop order and added travel visible before acceptance. At 360 × 720 the lower edge of Submit fare moved from y = 794 to y = 568, clear of the navigation. The panel shows each rider’s share without claiming an unverified saving.
- Combined two explanations of the public journey into one [walkthrough](screenshots/ride/after-walkthrough.png). On the profile, the [trust summary](screenshots/after-trust-320.png) now shows all four values before the refresh action.
- Corrected the demo’s scheduled match response and fare calculations. The rider’s share now agrees across preview, submission and revision. No backend code changed in this pass.

## UI/UX Pro Max follow-up

- Preserved Savari's light palette, typography, route artwork and existing navigation. Sign-in and first-time profile setup have separate progress labels. Public and rider icons share the same renderer.
- Added linked multi-field errors to [scheduled pickup](screenshots/after-mobile-schedule-errors.png), schedule editing, coordinates and fares. Kept the amount and quote controls reachable in the [fare dialog](screenshots/after-mobile-fare-revision.png).
- Improved attachments after rotation, added a copy action for the read-only family link and kept a manual fallback. A failed rider block can be retried independently. Profile data refreshes when the rider opens the screen.
- Removed a duplicate departure dropdown arrow and an unreachable second leave form. The existing confirmation dialog handles leaving. Consent controls explain how to recover when route data is unavailable.
- Tested the guide's custom device picker by keyboard and added a skip link. Menu labels can wrap on narrow phones.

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

The web app continues to use the existing API contracts, permissions, matching, fare calculations and authentication. This pass preserved seven pre-existing API changes and made no backend edits. Public sharing remains read only and approximate. Tests use local fixtures. The production build was checked with demo mode disabled.

See [Feature inventory](FEATURE-INVENTORY.md) and [Route coverage](ROUTE-COVERAGE.md) for supported actions and boundaries. The API does not currently enforce phone verification in matching or support men-only matching. The UI explains unavailable options.

## Evidence

- [Before and after screenshots](screenshots/)
- [Design system](DESIGN-SYSTEM.md) and [design direction](DESIGN-DIRECTION.md)
- [Mobile review and before-and-after screens](MOBILE-REVIEW.md)
- [Test results](TEST-REPORT.md) and [accessibility review](ACCESSIBILITY-REPORT.md)
- [Performance measurements](PERFORMANCE-REPORT.md) and [PWA behavior](PWA-INSTALLATION.md)
- [Production mobile simulation](evidence/lighthouse-mobile-simulated.json), [throttled mobile run](evidence/lighthouse-mobile.json) and [PWA validation](evidence/pwa-browser.json)
- [Tools actually used](TOOL-INVENTORY.md)

The broader redesign checks included the production build, both typechecks, 27 web unit tests, 3 API unit tests, 17 contrast checks, 43 Chrome tests, 41 Edge tests and 12 local HTTP tests. Four Edge cases timed out during setup or cleanup and passed on a single-worker rerun. Edge skipped two Chrome-only visual tests. Both browsers passed the extended host checks.

After the performance changes, the local production build of `/welcome` reached a **median Lighthouse score of 99** on each mobile profile and 100 on desktop. Accessibility, best practices and SEO scored 100. The [performance report](PERFORMANCE-REPORT.md) covers all six mobile runs, Windows and Linux test conditions and [visual comparisons](evidence/welcome-comparison.json). The production checks covered all 59 guide steps on each of two viewport profiles, offline recovery and app updates. These lab results cannot establish field INP or complete WCAG conformance.

## Remaining verification

Physical installation, standalone launch, screen reader and touch testing remain necessary. Firefox and WebKit could not launch on the Windows host. The tests did not use a live database, SMS, API, routing, geocoding or payment provider. The demonstration map uses public tiles. A potential API validation problem with more than five successful matches remains documented in the feature inventory. No deployment was performed.
