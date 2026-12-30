# Redesign progress

The first implementation checklist is preserved below. The follow-up checked rendered screens, the API source, browser results and controlled failure cases. The original captures remain in `screenshots/`.

## Follow-up verification

- [x] 1–2. Recheck repository rules, tools, routes and actual API behavior. Family sharing originates in ride chat. Fit uses additional travel time. Account counts do not establish phone verification.
- [x] 3–4. Extend baseline coverage for draft conflicts, interrupted writes, responsive signed-in screens and failure recovery.
- [x] 5–8. Keep the selected direction, improve shared components, feedback and public page loading.
- [x] 9–12. Address short screens, safe retries, reviewed pins, ride labels and missing recovery actions.
- [x] 13–14. Check installation, deep links, updates, illustrations and reduced motion.
- [x] 15–18. Check keyboard access, 200% root text, signed-in layouts and production performance. Review phone, tablet and desktop screenshots. Native browser zoom and touch remain device checks.
- [x] 19. Reconcile final [browser and HTTP evidence](TEST-REPORT.md), [production metrics](PERFORMANCE-REPORT.md) and [remaining checks](FINAL-SUMMARY.md#remaining-verification).

## Mobile review on 18 December

- [x] Follow the existing design system and use UI/UX Pro Max to review the number of choices, repeated text, grouping and reachability at each step. The [mobile review](MOBILE-REVIEW.md) links the comparisons and lists the 46 captured states by task.
- [x] Tighten sign-in and location selection. Keep decisions visible through the ride questions, make unavailable settings expandable and separate match review from browsing.
- [x] Fix overlapping attribution, the scheduled demo match, the booking handoff and inconsistent demo fare allocations. Check that the first match is actionable at 320 × 640 and 375 × 740.
- [x] Repeat the in-ride review at 360 × 720 and 320 × 640. Place the cab and route together, expose emergency help when opened, keep fare submission reachable and separate trip feedback from reports. [Compare the ride screens](MOBILE-REVIEW.md#ride-coordination-at-360--720).
- [x] Replace the repeated public tour with a single walkthrough. Check all three controls and update the reviewed desktop reference. Show the profile trust information before its refresh action.
- [x] Recheck the production build, app manifest, offline recovery, install guide, public actions and browser suite. Four Edge setup or cleanup timeouts passed in isolation. [See test results](TEST-REPORT.md).
- [x] Reach the 95 Lighthouse target for `/welcome`. Both [mobile profiles](PERFORMANCE-REPORT.md) scored a median of 99 on the local production build. All six runs scored at least 96. The [visual checks](evidence/welcome-comparison.json) cover the full page and both alternate previews at five widths.
- [x] Keep the physical device, assistive technology, live service and field checks open. No rider usability study was conducted.

## UI/UX Pro Max review on 17 December

The fresh check found that older tests targeted native dropdowns. The current app uses custom comboboxes. The corrected checks exposed a fare menu behind its dialog, a focused chat action hidden on rotation and stale data after blocking a rider.

- [x] Reconcile all routes and existing APIs with the [coverage inventory](ROUTE-COVERAGE.md).
- [x] Check form recovery, keyboard handling, dropdowns, touch targets and labels against the existing Savari system. Inspect phone, tablet and desktop captures.
- [x] Verify controlled failures for maps, session restore, drafts, joining, settlement and reporting. Check read-only sharing with active, expired and revoked data.
- [x] Confirm decline, stay and leave actions using demo rides. Verify missing route recovery and consent against a local HTTP fixture.
- [x] Keep API changes made outside this review intact. The frontend uses the existing contracts for pins, departure, schedules, fares and account actions.

The local checks cover every route and the supported workflows listed in the inventory. The guide and update notice now fit a 320px viewport. Physical installation, screen readers, live providers, field performance and cross-engine verification on Firefox and WebKit remain open.

## Follow-up evidence

- [Audit corrections](UI-UX-AUDIT.md) and [route coverage](ROUTE-COVERAGE.md) distinguish implemented journeys from unsupported product features.
- [Recovery scenarios](../../tests/integration/recovery.spec.ts) exercise the regular client against a local HTTP fixture. The tests check session recovery, draft conflicts, retries, pin stability and service coverage. These cases supplement the browser demo.
- [Browser scenarios](../../tests/e2e) include short screens, keyboard focus, contextual installation prompts, saved tutorial steps and riding with a group. See [test report](TEST-REPORT.md) for scope and limitations.

## First pass

- [x] 1. Discover repository rules, tools and local capabilities.
- [x] 2. Inventory web routes, API capabilities and user journeys.
- [x] 3. Capture baseline screenshots; add browser and unit regression coverage.
- [x] 4. Audit rendered entry, onboarding, planning, rides, profile and family sharing.
- [x] 5. Research interaction patterns and select a visual direction.
- [x] 6. Update semantic design tokens and document the system.
- [x] 7. Refine shared components and layout.
- [x] 8. Redesign marketing and public pages.
- [x] 9. Refine onboarding and authentication presentation.
- [x] 10. Refine app navigation and responsive layout.
- [x] 11. Refine planning and match presentation.
- [x] 12. Review remaining rider journeys and shared states.
- [x] 13. Build the interactive installation guide and improve PWA handling.
- [x] 14. Add original route artwork and reduced motion treatment.
- [x] 15. Check responsive layouts and accessibility.
- [x] 16. Measure production build and review performance.
- [x] 17. Run functional, visual and accessibility checks.
- [x] 18. Inspect resulting screens and fix issues.
- [x] 19. Finish evidence and limitations in the reports.

Baseline: web typecheck, 7 unit tests and 3 Chromium browser tests passed. API baseline: 2 tests passed. Screenshots use local demo data.
