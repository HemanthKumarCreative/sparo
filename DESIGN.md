---
version: alpha
name: Savari
description: Route signal design for shared cab coordination.
colors:
  primary: "#08665C"
  primary-hover: "#075249"
  on-primary: "#FFFFFF"
  secondary: "#153B38"
  signal: "#D6F36B"
  ink: "#102A2A"
  muted: "#455E60"
  background: "#F4F8F5"
  surface: "#FFFFFF"
  surface-raised: "#E8F2EC"
  border: "#C7DAD3"
  control-border: "#70847F"
  accent: "#D7F1E9"
  danger: "#B4232B"
  success: "#146B46"
  warning: "#785300"
  info: "#245C83"
  danger-surface: "#FCEBEC"
  success-surface: "#E1F3E7"
  warning-surface: "#FFF2D2"
  info-surface: "#E3F1FA"
  match: "#08665C"
  match-surface: "#D7F1E9"
  ride-live: "#08665C"
  ride-complete: "#146B46"
  ride-muted: "#52645E"
  disabled: "#DCE5E0"
  disabled-text: "#52645E"
  focus: "#08665C"
typography:
  display:
    fontFamily: "Outfit, Segoe UI, system-ui, sans-serif"
  body:
    fontFamily: "Work Sans, Segoe UI, system-ui, sans-serif"
rounded:
  control: "0.625rem"
  panel: "1rem"
  pill: "999px"
  device: "1.5rem"
  detail: "0.4rem"
spacing:
  field-gap: "1.5rem"
  page-max: "90rem"
  control-height: "3rem"
  gutter: "clamp(1rem, 4vw, 3rem)"
  section-gap: "clamp(3.5rem, 7vw, 7rem)"
layout:
  content-max: "76rem"
  sidebar: "15rem"
  touch-target: "3rem"
breakpoints:
  split: "37.5rem"
  workspace: "56.25rem"
  public-stack: "40.625rem"
motion:
  fast: "150ms"
  base: "220ms"
  enter: "380ms"
  ease: "cubic-bezier(0.22, 1, 0.36, 1)"
icons:
  small: "1rem"
  medium: "1.25rem"
  large: "1.5rem"
layers:
  navigation: "20"
  overlay: "40"
  skip-link: "60"
elevation:
  panel: "0 8px 28px color-mix(in srgb, var(--color-ink) 8%, transparent)"
components:
  button: {}
  field: {}
  status: {}
  dialog: {}
---

# Savari design

Canonical decisions: [`design-system/sparo/MASTER.md`](design-system/sparo/MASTER.md).

## Overview

Savari helps travellers coordinate shared cabs along compatible routes. The visual language is **Route signal**: pine, soft surfaces and a sparing lime signal. Route artwork gives public pages personality; task screens stay quiet.

Audience: cost-conscious travellers. Auth job: understand the brand, enter a phone, continue. Locale `en-IN`.

**Device rule:** the root opens the rider app on phones, tablets and installed PWA surfaces. Desktop browsers see the landing page. The explicit `/app` route opens the responsive rider app on any screen; `/welcome` opens the public site.

## Colors

| Token | Hex | Role |
| --- | --- | --- |
| primary | `#08665C` | Actions, wordmark, brand mark |
| primary-hover | `#075249` | Hover / pressed solids |
| on-primary | `#FFFFFF` | On primary |
| secondary | `#153B38` | Public hero and emphasis |
| signal | `#D6F36B` | Public calls to action |
| ink | `#102A2A` | Body + headings |
| muted | `#455E60` | Secondary |
| background | `#F4F8F5` | Canvas |
| surface | `#FFFFFF` | Work surfaces |
| surface-raised | `#E8F2EC` | Raised and grouped surfaces |
| border | `#C7DAD3` | Hairlines |
| accent | `#D7F1E9` | Soft wells |
| success | `#146B46` | Positive |
| danger | `#B4232B` | Errors |
| warning | `#785300` | Warnings |
| info | `#245C83` | Information |
| focus | `#08665C` | Focus rings |

Use theme utilities (`bg-primary`, `text-ink`) or `var(--color-*)`. Never hardcode hex in components. Use signal on public emphasis, accent for soft wells, and semantic status colors with text labels.

## Typography

**Outfit** (display/brand) + **Work Sans** (body/UI), self-hosted via `next/font`. Body 1rem / 1.55. Controls ≥48px. Sentence case.

## Layout

Public content is capped at 76rem. The app uses bottom navigation below 900px and a sidebar above it. Location selection splits into a search and map view from 600px. Safe areas use `env(safe-area-inset-*)`. The root selects the app on small or touch screens; `/app` opens the app on any screen and `/welcome` opens the public site.

## Elevation

Tonal surfaces + thin borders. No stacked card shadows. Accent washes for atmosphere only.

## Shapes

Controls `0.625rem`, panels `1rem`. Brand mark: Lucide `CarFront` on primary rounded square.

## Motion

CSS only: `--motion-fast` 150ms, `--motion-base` 220ms, `--motion-enter` 380ms, ease `cubic-bezier(0.22, 1, 0.36, 1)`. Enter = opacity + ≤12px rise. Honor `prefers-reduced-motion`.

## Components

`DESIGN.md` → `pnpm ui:tokens` → `tokens.generated.css` → Tailwind `@theme` → shadcn primitives in `src/components/ui` → feature UI. Lucide only. React Aria for place search. MapLibre for maps.

## Brand

- **Name:** Savari  
- **Tagline:** Share a Savari, Save Every Mile  
- **Mark:** Lucide `CarFront`

## Do's and Don'ts

- One primary action per decision  
- Prefer `bg-primary` over `bg-[var(--color-primary)]`  
- No cream/terracotta, purple glow, or dark-only themes  
- Never put tokens, phones, or route details in URLs, `localStorage`, or analytics  
