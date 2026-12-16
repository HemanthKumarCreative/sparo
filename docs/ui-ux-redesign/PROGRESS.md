# Redesign progress

The first implementation checklist is preserved below. The follow-up checked rendered screens, the API source, browser results and controlled failure cases. The original captures remain in `screenshots/`.

## Follow-up verification

- [x] 1–2. Recheck repository rules, tools, routes and actual API behavior. Family sharing originates in ride chat. Fit uses additional travel time. Account counts do not establish phone verification.
- [x] 3–4. Extend baseline coverage for draft conflicts, interrupted writes, responsive signed-in screens and failure recovery.
- [x] 5–8. Keep the selected direction, improve shared components, feedback and public page loading.
- [x] 9–12. Address short screens, safe retries, reviewed pins, ride labels and missing recovery actions.
- [x] 13–14. Check installation, deep links, updates, illustrations and reduced motion.
- [ ] 15–18. Recheck keyboard access, zoom, signed-in layouts and lab performance. Inspect updated captures.
- [ ] 19. Reconcile measurements and remaining limits in the reports.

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
