# CostRide Web — Figma / UI rules (PWA)

Product visual source of truth: [`DESIGN.md`](DESIGN.md) + locked system [`design-system/sparo/MASTER.md`](design-system/sparo/MASTER.md). Behaviour: [`UX-CONTRACT.md`](UX-CONTRACT.md).

This is a **standalone Progressive Web App** (not a Telegram Mini App). API lives in sibling `costride-api`.

## Auth & privacy

- Phone OTP via API; Bearer token stays **in memory** only
- Never put tokens, phones, or route details in URLs, `localStorage`, or analytics
- Service worker: shell precache only — never cache `/api` or Socket.IO

## Tokens

| Layer | Path |
| --- | --- |
| Authoring | `DESIGN.md` |
| Export | `pnpm ui:tokens` (if configured) → `scripts/write-ui-tokens.mjs` |
| Generated | `src/app/tokens.generated.css` — **never hand-edit** |
| Application | `src/app/globals.css` |

Never hardcode hex colors/fonts/radii — use `var(--color-*)`, `var(--font-*)`, `var(--radius-*)`, `var(--spacing-*)`.

## Components

- Primitives: `src/components/ui` + `workspace-ui.tsx`
- Feature UI: flat files under `src/components/`
- Icons: `lucide-react` only (via workspace `Icon`)
- Place search: React Aria combobox; maps: MapLibre

## Responsive

- Breakpoint `@media (max-width: 799px)`: task-first; context column hidden
- Controls ≥48px; safe-area via `env(safe-area-inset-*)`
- Light theme only
- **Phone UI everywhere:** `DeviceGate` always serves `RiderApp`; viewports ≥800px get a centered phone-width frame (~27rem) so the mobile UI is preserved on desktop

## Contracts

Duplicated Zod under `src/contracts/` (`@costride/shared` path alias). Sync with `costride-api` and bump `CONTRACT_VERSION` together.

## Figma MCP

1. `get_design_context` + `get_screenshot` before implementing
2. Translate MCP Tailwind into CostRide tokens/classes
3. Use localhost asset URLs from Figma MCP directly when provided
