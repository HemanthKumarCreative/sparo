# Mobile review, 18 December 2026

The biggest obstacle on small screens was finding the next action. A rider could see a compatible match but had to scroll past repeated route details and help to see either action. The first match now shows both actions above the bottom navigation at 320 × 640 and 375 × 740.

## Ride coordination at 360 × 720

The follow-up used a two-rider demo trip from the airport to the metro. The ride pane ran from y = 148 to y = 647. The table records the bottom edge of each action in CSS pixels immediately after entering the relevant state. It includes the app’s own scroll position. In the earlier cab form, for example, the pane was already 381px down the page.

| Action | Earlier | Revised | Screens |
| --- | ---: | ---: | --- |
| Accept rider after reviewing impact and stops | 1,138 | 957 | [Earlier](screenshots/ride/before-review.png) · [Revised](screenshots/ride/after-review.png) |
| Confirm cab booked | 891 | 541 | [Earlier](screenshots/ride/before-cab.png) · [Revised](screenshots/ride/after-cab.png) |
| Submit fare after entering ₹600 | 794 | 568 | [Earlier](screenshots/ride/before-split.png) · [Revised](screenshots/ride/after-split.png) |
| Open safety after returning from Fare | 1,055 | 545 | [Earlier](screenshots/ride/before-returned.png) · [Revised](screenshots/ride/after-returned.png) |

- The request still requires scrolling past the per-rider impact and proposed stops before the host can accept. After acceptance, the [booking handoff](screenshots/ride/after-confirmed.png) appears near the top. Once booked, the plate and both stops are visible together. The Trip details control expands to show the time zone, full pickup window, route, capacity, luggage, ride ID and rider list.
- The earlier [combined safety and feedback section](screenshots/ride/before-safety.png) opened below the fold. The [revised section](screenshots/ride/after-safety.png) reveals the emergency action with its explanation. [Trip feedback](screenshots/ride/after-feedback.png) has its own control when eligible. The test never initiates a call.
- On the shorter 320 × 640 screen the pane ended at y = 567. [Submit fare](screenshots/ride/after-split-320.png) ended at y = 552. [Open device emergency call](screenshots/ride/after-safety-320.png) ended at y = 559 after opening [Safety and reporting](screenshots/ride/after-booked-320.png). These positions assume the soft keyboard is closed.
- On the profile page, opening the [earlier trust summary](screenshots/ride/before-trust-320.png) left all the figures below the navigation. The [revised summary at 320 × 640](screenshots/after-trust-320.png) presents the limitation, status, trips, score, history and refresh control together. The outline marks keyboard focus.
- The [welcome walkthrough](screenshots/ride/after-walkthrough.png) shows one step at a time. Route, Matches and Ride replace numbered buttons and a second copy of the same steps. The active button is underlined and exposes its pressed state. At 390px wide the full page went from [4,262px tall](screenshots/ride/before-walkthrough-390.png) to [3,212px](screenshots/after-mobile-marketing.png). At 1,440px wide it went from 3,530px to [2,890px](screenshots/after-desktop-marketing.png).

## Earlier planning and account review at 375 × 740

The table gives each button's bottom edge in CSS pixels from the top of the viewport. The signed-in scroll area ends around y = 673. Sign-in uses the full 740px height. Measurements use local demo data and the initial position set by the app at each step, without manually scrolling to the button. Names, times, content length and font scaling can change these positions.

| Action | Earlier | Revised | Screens |
| --- | ---: | ---: | --- |
| Verify SMS code | 684 | 501 | [Earlier](screenshots/mobile/before-otp.png) · [Revised](screenshots/mobile/after-otp.png) |
| Use a different number | 804 | 613 | Same sign-in step |
| Confirm pickup | 772 | 638 | [Earlier](screenshots/mobile/before-pin.png) · [Revised](screenshots/mobile/after-pin.png) |
| Continue after departure time | 721 | 668 | [Revised](screenshots/mobile/after-time.png) |
| Continue from preferences, now labelled Find matching rides | 805 | 611 | [Earlier](screenshots/mobile/before-riders.png) · [Revised](screenshots/mobile/after-riders.png) |
| View details | 817 | 497 | [Earlier](screenshots/mobile/before-matches.png) · [Revised](screenshots/mobile/after-matches.png) |
| Request to join | 873 | 497 | Same result card |
| Edit schedule | 725 | 423 | [Earlier](screenshots/mobile/before-manage.png) · [Revised](screenshots/mobile/after-manage.png) |

At 320 × 640, the credits wrapped across the map controls. The map now reserves the actual height of the credits. Compare the [intermediate layout](screenshots/mobile/pin-320-intermediate.png) with the [corrected controls](screenshots/mobile/pin-320-fixed.png). After choosing a search result the screen can scroll just enough to reveal confirmation. Manual map movement and GPS updates keep their own position.

## Where the interface asks for attention

| Screen or task | What stays prominent | What changed |
| --- | --- | --- |
| Public entry, install, shared trip and missing page | A next step and the purpose of the page | Shorter entry copy, consistent navigation and a compact pickup window with a time zone. The share view keeps its read-only limits visible. |
| Welcome, phone, SMS, name and gender | One field or decision, progress and recovery | Removed a repeated code-sent banner and tightened gaps within labelled fields. Resend and change-number remain available. |
| Destination, search, pickup and map | Search, pin position, selected place and confirmation | The map leaves room for confirmation. Full place text remains available under the pin. Coordinates and optional stop names expand on demand. |
| Time, seats, bags and preferences | One question, selection and next action | On short phones the map can expand on demand. Later steps can also collapse the stops. Active choices and settings that need clearing stay visible. Unavailable choices have an explanation. |
| Matches, details, joining and hosting | Route summary, time, capacity, fit and the decision | Details open in a dedicated review. Host consent and location sharing stay visible before sending. The [request review](screenshots/after-mobile-join-review.png) keeps both actions in view at 375px. Returning restores focus to the action that opened the review. |
| My rides, scheduling and history | Relevant rides and the current edit | A [single empty state](screenshots/mobile/after-empty.png) replaces [two empty sections](screenshots/mobile/before-empty.png). Editing a scheduled trip hides competing match actions. The demo now returns a valid scheduled match. |
| Join requests, booking, trip updates and safety | Decision impact, current responsibility and the relevant action | Times share a zone label. Booking and departure wait while a rider decision refreshes. The plate and route precede the expandable trip information. Safety and eligible trip feedback have separate controls. |
| Chat, attachment choices and family sharing | Message composer, scope and revocation | Checked that switching panels and opening a link keeps the composer and scope understandable. The shared link omits chat and payment details. |
| Fares and revisions | Total, quote type and individual shares | The amount and quote type share a row where space allows. The display shows actual shares and total without claiming savings against an unknown solo fare. The demo previously [split every fare equally](screenshots/mobile/before-current.png). The [preview](screenshots/mobile/after-split.png), [submitted fare](screenshots/mobile/after-current.png) and [revision](screenshots/mobile/after-revision.png) now agree. Optional charges and receipts remain expandable. With the final quote selected, compare the [320px](screenshots/after-mobile-fare-revision.png) and [375px](screenshots/after-mobile-revision-375.png) revision dialogs. |
| Profile and recovery | Editable details, save state and error recovery | Compact spacing groups labels with their controls. Trust, blocking and privacy remain separate expandable sections. |

## How to check

The earlier local demo walkthroughs captured 46 interface states at 375 × 740 in Windows Chrome with touch emulation and reduced motion. A second size, 320 × 640, exposed the wrapped credits and short-screen problems. These are states within the [route inventory](ROUTE-COVERAGE.md). The [browser report](TEST-REPORT.md) includes the wider layout and failure tests.

The repeatable checks in [responsive.spec.ts](../../tests/e2e/responsive.spec.ts) test the top and bottom of buttons with `elementFromPoint` before browser automation can scroll them into view. The follow-up replayed the ride and welcome walkthroughs at 360 × 720 and 320 × 640. [coordination.spec.ts](../../tests/e2e/coordination.spec.ts) checks cab entry, safety, the emergency button and submission before clicking. It compares the amount for each rider across submission and checks that at least 99% of each revision button is in view on all three portrait sizes. [journey.spec.ts](../../tests/e2e/journey.spec.ts) covers return focus and scheduled management.

This is a visual and interaction review. Button positions measure reachability. They cannot establish how much effort real riders experience. Long content, expanded sections and landscape layouts still require scrolling. Physical touch, soft keyboards, assistive technology, live provider data and observed rider usability remain to be checked.
