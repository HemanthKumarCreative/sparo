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

- At 844 × 390 and 768 × 1024 with the root text size doubled for the latter, tests check phone number, SMS code, display name and primary actions. A 568 × 320 landscape test covers the four setup steps, match details, review and return.
- The reachability check scrolls user-scrollable containers only. It probes the top, centre and bottom of each control with `elementFromPoint` to detect overlays. Overflow checks also examine the rider shell and its internal scrolling panels.
- Before the follow-up, a fixed sheet could cover ride choices. Buttons and headings now follow document flow. The phone review keeps the stop labels and map markers in separate areas. The guide scrolls back to the instruction when navigation would leave it offscreen.

## Limits

Automated checks cannot establish full WCAG conformance. Real screen readers, touch hardware, OS text scaling and native browser zoom need further manual verification, especially maps, dialogs and the OS installation sheet.
