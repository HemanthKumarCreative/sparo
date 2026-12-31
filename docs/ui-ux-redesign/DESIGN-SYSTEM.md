# Design system

## Source of truth

`DESIGN.md` holds semantic tokens. `pnpm ui:tokens` generates `src/app/tokens.generated.css` for Tailwind and CSS. The dev and build scripts run the generator. Shared foundation rules live in `base.css`; public styles live in `public-site.css`. Workspace styles load through `workspace-styles.css`, which imports `globals.css`, `workspace.css` and `rider-experience.css`.

## Decisions

| Area | Use |
| --- | --- |
| Color | Pine for actions, deep pine for public sections, lime for the primary public action. Use labeled success, warning, error and information states. |
| Type | Outfit for headings and brand; Work Sans for UI and body. Next serves local font files. |
| Layout | Public content up to 76rem; search and map split from 600px; workspace sidebar from 900px. Smaller screens use bottom navigation. |
| Controls | 48px target where practical, visible labels and focus rings, 0.625rem control radius, 1rem panel radius. |
| Motion | 150ms feedback, 220ms state changes, 380ms highlights. Reduced motion removes transitions and highlights. |
| Assets | Lucide icons, original SVG route art and generated local app icons. Demo captures are labeled as demos. |

## Component ownership

| Shared implementation | Used for |
| --- | --- |
| `components/ui` | Buttons, fields, status messages, selects and confirmation dialogs |
| `departure-picker` | Every date and time choice for departures, using the ride choice tiles and shared selects |
| `workspace-ui` | Icons, disclosure and empty states |
| `route-illustration` | Original route graphic on public and desktop sign-in surfaces |
| `marketing-landing`, `hero-visual` | Server rendered public content and the shared-travel hero scene |
| `rider-shell`, `rider-app` | Responsive workspace and navigation |
| `live-matches`, `ride-dashboard` | Match review and role dependent ride coordination |
| `pwa-install-provider`, `pwa-install-hint`, `pwa-install.js` | Installation capability, in-place prompt and short browser sheet |
| `network-notice` | Connection feedback in the workspace |

Keep private coordinates and credentials out of public surfaces. Display the source data and permissions provided by the API; a route fit is not a seat reservation or identity check.

## Small screens

- Group one question with its choices, its position in the sequence and its action. Use an explicit verb on the last action, such as “Find matching rides”.
- Keep location sharing, consent and the effect of submitting visible at the point of decision. Put secondary explanations in a disclosure and hide unavailable preferences. Keep a way to clear a saved preference that is no longer available.
- Give attribution enough height to wrap. Keep the selected place readable below the pin even when an input truncates it. Show pickup windows with their time zone and enough date information for midnight or a change of offset.
- Use a scrollable form for fare revisions on portrait phones, with actions outside the scrolling region. Very short screens can scroll the complete dialog. The [mobile examples](MOBILE-REVIEW.md) show how these choices affect each step.

## Reuse

- `/` and `/welcome` use the same marketing page.
- Both rider entry points render `RiderWorkspace` and its `RiderShell`. The device gate loads the workspace only for app visitors. The guide and contextual prompts share `PwaInstallProvider`.
- Shared button, status, field and dialog components keep task screens consistent. The error and missing page views use the public controls so they do not load workspace styles.
- The two map states share editable stop controls. Pin confirmation stays separate from search and GPS. A rider can add a short label for use in their ride.
- `riderLabel` and `otherRiders` keep participant numbering consistent across overview, chat, fare, reporting and feedback. `ride-links` is the shared reader for invitation, pool and request parameters.
- Radio selections show a check mark as well as color. The route line draws once and newly presented results enter with a short transition. Both effects require a preference for normal motion.
- Public and rider components share the Lucide renderer in `src/components/icon.tsx`. The marketing layout, route artwork and feature card icons render on the server. The brand mark imports only the Lucide CarFront glyph and uses the shared stroke and size tokens so the client error page can omit the rider icon registry.
- The shared select wraps long values, shows a visible focus outline on options and keeps menus inside native dialogs when needed. A body portal is outside the browser's active modal layer.
- `FieldErrorSummary` groups multiple issues above the relevant fields. Its links move directly to the input. A single error focuses the control and keeps the explanation in its accessible description.
- Copying a guide or family URL uses the same clipboard helper. Failure leaves the text selected for manual copying. A family URL is available only after an explicit creation action.
