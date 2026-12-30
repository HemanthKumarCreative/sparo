# Accessibility review

## Checks

The design targets WCAG 2.2 AA. `node scripts/check-color-contrast.mjs` checks 17 semantic pairs from the generated tokens. All passed. Normal text pairs range from 4.88:1 to 15.14:1. The control border is 3.70:1 on the page and 3.97:1 on the surface. These are representative token pairs, not a full conformance audit.

Playwright runs axe with WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags on the public site, install guide, sign in, family share, missing page recovery, signed in profile, rides, preferences and match review. Initial runs found missing accessible names and transient contrast during button transitions. The controls and transitions were corrected; see TEST-REPORT.md for the final runs.

## Interaction review

- Headings, landmarks, field labels, status announcements and visible focus support keyboard and screen reader use. The live cancellation dialog starts on the safe choice, traps Tab in both directions and returns focus on Escape. Arrow keys, Home and End navigate ride tabs. Tab then enters the selected panel.
- Map selection has search and coordinate controls as alternatives. Attribution remains visible and links to its providers.
- Navigation adapts to the available width. Responsive tests cover 320–2560px and a landscape viewport. Screenshots were inspected at phone, tablet and desktop sizes.
- Motion respects `prefers-reduced-motion`. Color is paired with text for statuses and compatibility.
- Controls use a 48px target where practical. Dense map controls and browser supplied UI still require device checks.
- Journey check-ins open in the visible Route tab. The browser flow also checks that Overview, Chat and Fare remain usable before opening Route.

## Short screens and large text

- The [trust summary at 320 × 640](screenshots/after-trust-320.png) keeps the focused heading, labelled values and refresh action visible. Disclosure controls reveal a short section or the start of longer content without shifting focus to a different control. The separate [safety panel](screenshots/ride/after-safety-320.png) puts emergency guidance before reporting.
- The public walkthrough uses named buttons with a pressed state and an underline. The currently selected example has a descriptive image alternative. The visible text and image change together.
- At 844 × 390 and 768 × 1024 with the root text size doubled for the latter, tests check phone number, SMS code, display name and primary actions. A 568 × 320 landscape test covers the four setup steps, match details, review and return.
- The reachability check scrolls user-scrollable containers only. It probes the top, centre and bottom of each control with `elementFromPoint` to detect overlays. Overflow checks also examine the rider shell and its internal scrolling panels.
- Before the follow-up, a fixed sheet could cover ride choices. Buttons and headings now follow document flow. The phone review keeps the stop labels and map markers in separate areas. The guide scrolls back to the instruction when navigation would leave it offscreen.

## UI/UX Pro Max verification

- The shared screen check measures rendered controls at their actual size, including native disclosure summaries and the clickable labels around radio buttons and checkboxes. The project uses a 44 CSS pixel minimum for these phone checks, with a 48px default. Inline map attribution, invisible form plumbing and controls in closed sections are excluded. This is a project usability test, separate from the WCAG 2.2 minimum.
- Follow-up axe scans include destination search, departure, seats, luggage, scheduled pickup errors, edit schedule, cab booking, generated family link, fare split, revision dialog, check-in, safety reporting, feedback and the expanded privacy area. The mobile host journey uses a 320 × 690 viewport and a dark OS preference. Savari declares a light color scheme.
- Keyboard navigation includes type-ahead, Home, ArrowDown, Enter and Space on device choices. Long names wrap in the 320px installation guide. The skip link now reaches the guide's main content. Focus remains visible when a family action rotates to 568 × 320.
- A 200% root text test covers the display name, gender and final account action as well as phone and SMS. Invalid form checks verify that links move focus to the right field, typed values remain and the accessible description identifies the problem.
- The fare dialog keeps the quote and extra charge menus active inside the browser's modal layer. On cancellation the opener regains focus. The payment issue, leave pool and account deletion dialogs initially focus the safe option. The leave dialog also passed the screen and keyboard checks at 320px.
- The rider shell keeps horizontal safe area insets from the body. The header and bottom controls handle vertical insets. These rules still need a physical device with a cutout and an on-screen keyboard.

## Mobile follow-up

The [small-screen review](MOBILE-REVIEW.md) checks that map and ride setup buttons receive a tap near both vertical edges, including when credits wrap. Unavailable preferences have a keyboard-accessible explanation. The current option remains selectable, with an accessible name and checked state. The match review returns focus to its opener. The schedule editor hides unrelated actions until editing ends.

## Limits

Automated checks cannot establish full WCAG conformance. Real screen readers, touch hardware, OS text scaling and native browser zoom need further manual verification, especially maps, dialogs and the OS installation sheet.
