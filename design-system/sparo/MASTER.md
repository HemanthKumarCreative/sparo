# Savari design system

The source of tokens is [DESIGN.md](../../DESIGN.md). Run `pnpm ui:tokens` after changing its front matter. The generated CSS feeds Tailwind and shared components.

## Direction

Route signal pairs deep pine and off white with a limited lime accent for public calls to action. Original route artwork gives the public site character. Forms, decisions and private information use quiet surfaces and clear labels.

## Surfaces

| Surface | Layout |
| --- | --- |
| Public | `/welcome` and desktop root; responsive hero, walkthrough, trust information and in-place Install Savari |
| Rider | `/app` on any screen; root on phones and touch devices. Bottom navigation on smaller screens, sidebar from 900px |
| Location | Search and map together from 600px; search and map with confirmation on smaller screens |
| Installation | Install Savari on the marketing page and in the rider app; `/install` redirects to `/app` |
| Shared progress | Read only, with a separate unavailable state |

## System

- Outfit for display and brand; Work Sans for text and controls. Both are served by Next.
- Use semantic colors from `DESIGN.md`. Pair status colors with text.
- Use Lucide for icons. Brand mark: CarFront on a primary field.
- Prefer 48px controls, visible labels, visible focus and safe area padding.
- Use shared buttons, fields, status messages and dialogs before creating variants.
- Use CSS transitions for immediate feedback; honor reduced motion. Avoid delaying actions for animation.
- Preserve API permissions, private coordinates and existing validation.

See [design system notes](../../docs/ui-ux-redesign/DESIGN-SYSTEM.md) for component ownership.
