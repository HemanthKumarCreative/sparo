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
| `workspace-ui` | Icons, disclosure and empty states |
| `route-illustration` | Original route graphic on public and desktop sign-in surfaces |
| `marketing-landing`, `product-preview` | Server rendered public content and interactive walkthrough |
| `rider-shell`, `rider-app` | Responsive workspace and navigation |
| `live-matches`, `ride-dashboard` | Match review and role dependent ride coordination |
| `pwa-install-provider`, `install-guide`, `pwa-install-hint` | Installation capability, tutorial and contextual entry |
| `network-notice` | Connection feedback in the workspace |

Keep private coordinates and credentials out of public surfaces. Display the source data and permissions provided by the API; a route fit is not a seat reservation or identity check.

## Reuse

- `/` and `/welcome` use the same marketing page and walkthrough.
- Both rider entry points render `RiderWorkspace` and its `RiderShell`. The device gate loads the workspace only for app visitors. The guide and contextual prompts share `PwaInstallProvider`.
- Shared button, status, field and dialog components keep task screens consistent. The error and missing page views use the public controls so they do not load workspace styles.
- The two map states share editable stop controls. Pin confirmation stays separate from search and GPS. A rider can add a short label for use in their ride.
- `riderLabel` and `otherRiders` keep participant numbering consistent across overview, chat, fare, reporting and feedback. `ride-links` is the shared reader for invitation, pool and request parameters.
- Radio selections show a check mark as well as color. The route line draws once and newly presented results enter with a short transition. Both effects require a preference for normal motion.
