---
version: alpha
name: Sparo
description: Share a Spare, Save Every Mile — match spare seats from the same starting point.
colors:
  primary: "#0F766E"
  primary-hover: "#0D5F59"
  on-primary: "#FFFFFF"
  ink: "#0F172A"
  muted: "#475569"
  background: "#F0FDFA"
  surface: "#FFFFFF"
  border: "#B6E5DE"
  accent: "#CCFBF1"
  danger: "#DC2626"
  success: "#16A34A"
  focus: "#0F766E"
typography:
  display:
    fontFamily: "Outfit, Segoe UI, system-ui, sans-serif"
  body:
    fontFamily: "Work Sans, Segoe UI, system-ui, sans-serif"
rounded:
  control: "0.75rem"
  panel: "1.25rem"
spacing:
  field-gap: "1.5rem"
  page-max: "90rem"
  control-height: "3rem"
components:
  button: {}
  field: {}
  status: {}
  dialog: {}
---

# Sparo design

Canonical decisions: [`design-system/sparo/MASTER.md`](design-system/sparo/MASTER.md).

## Overview

Sparo matches commuters who start from the same point with spare seats heading toward their drop-off. Visual language: **trust teal + eco green on cool mist** — Minimalism/Swiss clarity, mobile-first PWA, light theme only.

Audience: daily urban/suburban Indian commuters. Auth job: trust the brand, enter a phone, continue. Locale `en-IN`.

**Device rule:** phone/tablet/PWA get the rider app inside the `app-phone` shell; desktop/laptop browsers get the marketing landing (install funnel) via `DeviceGate`.

## Colors

| Token | Hex | Role |
| --- | --- | --- |
| primary | `#0F766E` | Actions, wordmark, brand mark |
| primary-hover | `#0D5F59` | Hover / pressed solids |
| on-primary | `#FFFFFF` | On primary |
| ink | `#0F172A` | Body + headings |
| muted | `#475569` | Secondary |
| background | `#F0FDFA` | Canvas |
| surface | `#FFFFFF` | Work surfaces |
| border | `#B6E5DE` | Hairlines |
| accent | `#CCFBF1` | Soft wells |
| success | `#16A34A` | Savings / positive |
| danger | `#DC2626` | Errors |
| focus | `#0F766E` | Focus rings |

Use theme utilities (`bg-primary`, `text-ink`) or `var(--color-*)`. Never hardcode hex in components.

## Typography

**Outfit** (display/brand) + **Work Sans** (body/UI), self-hosted via `next/font`. Body 1rem / 1.55. Controls ≥48px. Sentence case.

## Layout

Shell max 90rem. Below 800px: task-first. Safe-area via `env(safe-area-inset-*)`. Marketing content max ~72rem. Auth: brand-first; OTP is the only interaction card.

## Elevation

Tonal surfaces + thin borders. No stacked card shadows. Accent washes for atmosphere only.

## Shapes

Controls `0.75rem`, panels `1.25rem`. Brand mark: Lucide `CarFront` on primary rounded square.

## Motion

CSS only: `--motion-fast` 150ms, `--motion-base` 220ms, `--motion-enter` 380ms, ease `cubic-bezier(0.22, 1, 0.36, 1)`. Enter = opacity + ≤12px rise. Honor `prefers-reduced-motion`.

## Components

`DESIGN.md` → `pnpm ui:tokens` → `tokens.generated.css` → Tailwind `@theme` → shadcn primitives in `src/components/ui` → feature UI. Lucide only. React Aria for place search. MapLibre for maps.

## Brand

- **Name:** Sparo  
- **Tagline:** Share a Spare, Save Every Mile  
- **Mark:** Lucide `CarFront`

## Do's and Don'ts

- One primary action per decision  
- Prefer `bg-primary` over `bg-[var(--color-primary)]`  
- No cream/terracotta, purple glow, or dark-only themes  
- Never put tokens, phones, or route details in URLs, `localStorage`, or analytics  
