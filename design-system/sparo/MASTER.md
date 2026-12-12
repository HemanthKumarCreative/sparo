# Sparo Design System — MASTER

**Status:** Locked decision set (2026-03-10)  
**Sources:** ui-ux-pro-max (`--design-system`, color, style, typography, landing, gsap, ux, web) + Sparo product constraints  
**Stack:** Next.js 16 · React 19 · Tailwind CSS v4 · shadcn/ui (New York) · Lucide · React Aria (places)

---

## Product frame

| Decision | Choice |
| --- | --- |
| Product | Mobile-first commute carpool PWA |
| Surfaces | **Phone/tablet/PWA:** rider app · **Desktop:** marketing + install only |
| Theme | **Light only** (no dark mode) |
| Locale | `en-IN` |
| Style | **Minimalism & Swiss** — clean, geometric, high contrast, essential only |
| Landing pattern | **Hero-centric** → value strip → install CTA |
| App pattern | Task-first below 800px; one primary action per decision |

### Explicit rejections

| Rejected | Why |
| --- | --- |
| Dark slate + route-blue system from default `--design-system` | Conflicts with light-only Sparo; generic SaaS map look |
| Warm cream + terracotta / purple glow | AI-default / brand-collision looks |
| Zero-radius Swiss extreme | Poor for 48px mobile controls |
| GSAP as a runtime dependency | Prefer CSS motion for PWA weight; same timing language |
| Emoji icons | Lucide only |
| Multi-card SaaS kit on marketing | Cards only for interaction (copy link / forms) |

---

## Color palette (locked)

Adapted from ui-ux-pro-max **Real Estate/Property (trust teal)** + **EV eco green** (savings), forced light mode and AA-friendly on-primary white.

| Token | Hex | Role |
| --- | --- | --- |
| `primary` | `#0F766E` | Brand actions, wordmark, mark field |
| `primary-hover` | `#0D5F59` | Pressed / hover solids |
| `on-primary` | `#FFFFFF` | Text/icons on primary |
| `ink` | `#0F172A` | Headings + body |
| `muted` | `#475569` | Secondary copy |
| `background` | `#F0FDFA` | App / marketing canvas |
| `surface` | `#FFFFFF` | Forms, panels, sheets |
| `border` | `#B6E5DE` | Hairlines |
| `accent` | `#CCFBF1` | Soft wells / washes |
| `success` | `#16A34A` | Savings / positive |
| `danger` | `#DC2626` | Errors |
| `focus` | `#0F766E` | Focus rings (≥3:1 non-text) |

**Rule:** components use `bg-primary` / `text-ink` / `var(--color-*)` — never raw hex in feature UI.

---

## Typography (locked)

| Role | Family | Source |
| --- | --- | --- |
| Display / brand | **Outfit** | ui-ux Geometric Modern / Bauhaus Geometric |
| Body / UI | **Work Sans** | Geometric Modern pairing |

- Self-hosted via `next/font` only (no runtime Google CSS)
- Body ≥16px, line-height ~1.55
- Labels: sentence case
- Brand wordmark: Outfit bold, tight tracking

---

## Shape & spacing (locked)

| Token | Value |
| --- | --- |
| `--radius-control` | `0.75rem` (12px) |
| `--radius-panel` | `1.25rem` (20px) |
| `--spacing-control-height` | `3rem` (48px) — Android-first touch |
| `--spacing-field-gap` | `1.5rem` |
| `--spacing-page-max` | `90rem` app shell · marketing content `72rem` (`max-w-6xl`) |
| Breakpoint | `799px` task-first; `800px+` desktop marketing landing |

Safe areas: `env(safe-area-inset-*)` on shell padding and fixed chrome.

---

## Component library (locked)

| Layer | Choice |
| --- | --- |
| Primitives | **shadcn/ui** New York + CVA + Radix (`Button`, `Input`, `Label`, `Alert`, dialogs) |
| Utilities | Tailwind v4 `@theme inline` from `tokens.generated.css` |
| Forms | `FormField` + visible labels + inline errors (no placeholder-only) |
| Place search | React Aria ComboBox |
| Maps | MapLibre |
| Icons | **Lucide** outline, stroke ~2 · brand mark: `CarFront` |
| Toasts | None — persistent `Status` / `Alert` only |

Do **not** add Material / MUI / another icon pack.

---

## Motion (locked)

| Token | Value | Use |
| --- | --- | --- |
| `--motion-fast` | `150ms` | Hover / press color |
| `--motion-base` | `220ms` | UI state |
| `--motion-enter` | `380ms` | Page / section enter |
| `--ease-standard` | `cubic-bezier(0.22, 1, 0.36, 1)` | Enters |

- Implementation: **CSS only** (opacity + translateY ≤12px)
- Marketing: one hero enter; no scroll-stagger spam
- App: busy spinner on buttons; no decorative loop motion
- Always honor `prefers-reduced-motion: reduce` → final state, no enter animation
- No parallax on copy or controls

---

## Mobile-first UX rules (locked)

1. Controls ≥ **48px** tall; ≥8px gap between targets  
2. `touch-action: manipulation` on buttons/links  
3. Document scroll primary; no fixed footers over editable fields on auth  
4. `DeviceGate`: phone/tablet/PWA → `RiderApp` in `app-phone` shell; desktop → `MarketingLanding`
5. Loading gate shows brand-colored placeholder (no blank “Loading…”)  
6. OTP: paste allowed, `autocomplete` set, values preserved on error  
7. **Scroll:** no fat custom bars · touch = overlay/hidden chrome · desktop = thin thumb · `overflow-x: clip` · `overscroll-behavior-y: contain` · smooth anchors with reduced-motion → `auto` · `scroll-padding` for sticky header / bottom nav

---

## Assets (locked)

| Asset | Decision |
| --- | --- |
| Brand mark | Lucide `CarFront` on primary rounded square |
| PWA icons | Solid primary field + Lucide car-front SVG (`/icons/icon.svg`) |
| Marketing hero photo | Free Unsplash road/drive still (local `/images/sparo-hero.jpg`) + credit |
| Illustrations | Prefer photo or Lucide — no custom AI illustration kits |

---

## Page overrides

- `pages/marketing.md` — hero-centric desktop landing  
- Rider app screens follow this MASTER + existing `UX-CONTRACT.md` flows  

---

## Ownership pipeline

`DESIGN.md` (authoring) → `pnpm ui:tokens` → `src/app/tokens.generated.css` → Tailwind `@theme` + `globals.css` → shadcn primitives → feature UI.
