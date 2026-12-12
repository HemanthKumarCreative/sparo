# Marketing landing (desktop) — override

Extends `MASTER.md`. Desktop/laptop home surface via `DeviceGate` (phone/tablet/PWA open the rider app instead).

## Pattern

**Hero + Features + CTA** (ui-ux-pro-max), kept minimal Swiss:

1. Full-bleed sticky hero (brand + tagline + one line + one primary CTA)
2. Value strip (3 points, no card kit) + bridge CTA
3. Install funnel (copy link → platform steps)
4. Footer

## Must

- Brand name is the hero-level signal (h1 once). Header shows wordmark only after scroll.
- One primary CTA language: **Install on your phone** (hero + value strip). Header uses short **Install**.
- Header: transparent on hero; solid surface bar after scroll (readable on light sections).
- Next-section cue in hero (“How it works”) — don’t hide that more exists below the fold.
- Cards only around the copy-link control.
- Install as a 2-step funnel: send link → add to home screen.
- `prefers-reduced-motion` disables hero enter + uses `auto` scrollIntoView.
- Sticky photo stays full-frame while the value sheet scrolls over it.
- Accessibility (ui-ux-pro-max §1): skip → `#main` (focusable), 4.5:1 CTA contrast, visible focus rings, `scroll-padding` ≥ fixed header, labeled copy field + live status, decorative Lucide icons `aria-hidden`, list roles when `list-style: none`.

## Must not

- Stats strips, badge clusters, or floating labels on the hero photo
- Competing solid CTAs in header + hero with different labels
- App shell / OTP on this surface
- Footer text smaller than 14px / low-contrast muted-on-muted
