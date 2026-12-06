---
version: alpha
name: CoStride
description: A calm shared-travel companion, with the clarity of airport wayfinding.
colors:
  primary: "#0F3D4C"
  primary-hover: "#0A2C37"
  ink: "#1C1917"
  muted: "#57534E"
  background: "#F6F3EE"
  surface: "#FFFFFF"
  border: "#E7E5E4"
  accent: "#E6F1F4"
  danger: "#9F1239"
  success: "#0F6E56"
  focus: "#1D4ED8"
typography:
  display:
    fontFamily: "Manrope, Segoe UI, system-ui, sans-serif"
  body:
    fontFamily: "Manrope, Segoe UI, system-ui, sans-serif"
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

# CoStride design

## Overview

CoStride is a travel workspace for arranging shared cab journeys inside Telegram, anywhere the configured routing and place services support. The design direction is coastal paper: warm ivory canvas, deep teal actions, and quiet white work surfaces. A compact navigation rail, clear route timelines, and one primary action per decision. The route, departure and people matter more than promotional content. No speculative savings, ratings or booking claims. English (`en-IN`) is the initial locale; pickup times use an explicit named timezone with daylight-saving validation. New drafts start from the device timezone, while historical drafts retain Asia/Kolkata.

## Colors

Warm ivory establishes the canvas, white contains work, and deep teal identifies the current destination and primary actions. A pale coastal wash groups supporting information. Rose includes an error label and a pale error surface. The application explicitly uses a light theme, including inside Telegram dark mode. Forced-colors uses system colors. No gradients, decorative charts or invented maps.

## Typography

Manrope, self-hosted at build time, handles headings and body text, with Segoe UI and platform system fonts as fallbacks, including local-script fallbacks. No remote font requests or layout shifts from late swaps. Body text is 1rem/1.55, inputs remain at least 16px, and page titles scale from 1.8rem to 2.65rem. Numeric amounts and route metrics have stronger hierarchy. Labels use sentence case; small wayfinding labels may be uppercase.

## Layout

The shell has a 90rem maximum width. Above 800px a compact navigation rail sits beside the workspace; below it, three labelled navigation buttons form a normal-flow row above the task. Nothing floats over the keyboard or forms. Wide layouts pair profile editing with settings, location inputs with the real map, route settings with results, and chat with location sharing. Below 1200px the planner stacks; below 800px remaining columns recompose into one flow. Safe-area and Telegram insets remain supported. The document scrolls; only the bounded chat history and place suggestions have local scrolling.

Pickup, destination and review are explicit steps. Coordinates are available in a labelled disclosure rather than competing with search and GPS. The review contains the selected endpoints and separates journey settings from route/match results. Ride cards prioritize departure, added drive, distance and capacity; the request review retains the complete consent and privacy details.

Current rides use five working destinations: Overview, Cab & travel, Chat & location (while active), Fare & payments, and Safety & feedback. Panels stay mounted to retain edits. Requests and membership changes use disclosures; route changes needing consent open automatically. Scheduled trips remain visible below the current ride, with a dedicated manage/activation screen. Unavailable actions explain when they become relevant.

## Elevation & Depth

Use tonal surfaces and thin borders, not card shadows. Only modal backdrops obscure content. No floating navigation over editable fields.

## Shapes

Controls have 0.75rem corners and work surfaces have 1.25rem corners. Soft borders and a light shadow separate work surfaces. The paired-stop route mark uses connected circles; numbered stop timelines express real order. Line icons support visible labels. Neither the logo nor a progress indicator implies a cab has been booked.

## Components

Token ownership is Model A: this file → official `designmd export --format css-tailwind` → `scripts/write-ui-tokens.mjs` CSS adapter → `apps/web/src/app/tokens.generated.css` → Tailwind utilities and global CSS → shared primitives. Generated CSS is never hand-edited. Lint and regenerate when changing tokens. Mini App chrome uses Tailwind CSS and the shadcn primitives in `apps/web/src/components/ui`.

`Button` owns emphasis (solid/outline/ghost), intent, 48px targets, stable busy labels, hover/pressed/disabled and focus-visible states. `Status` owns persistent text/live announcements. `FormField` owns label/help/error linkage. App-owned native `<dialog>` wraps browser focus trapping/inert behavior with initial safe focus and restoration. Gender uses a visible radio group, with no popup ownership ambiguity. Spinner motion stops under reduced motion. Saving never relocates the form.

`workspace-ui.tsx` owns labelled navigation, line icons, empty states and native disclosures. `ride-dashboard.tsx` composes the current ride without changing API contracts. `workspace.css` owns the new layout and presentation layer over shared control/map mechanics in `globals.css`. Confirmation dialogs contain their own reason fields and inline failures; no browser prompt or confirm dialogs remain. Destructive outline controls remain visually secondary.

## Do's and Don'ts

Location selection reuses fields, buttons, statuses and the shared confirmation dialog. React Aria owns the searchable place combobox: keyboard selection, IME-safe input, portal focus and bounded popup. Popup border/radius match the input group; its outer width includes the group's two 1px borders. MapLibre owns map panning/zoom, with an explicit centre pin and an equivalent coordinate input. No decorative or invented map. Source/accuracy, provider attribution, service-area errors and confirmation stay in readable HTML outside the canvas. Two-finger panning leaves phone document scrolling available. Saved trip drafts and user confirmation are separate states; neither implies road feasibility or a cab booking.

- Keep actions and recovery near the affected fields.
- Treat contact sharing as a precise disclosure, never identity verification.
- Do not add tabs, links or ride actions before their destinations work.
- Never put secrets or personal route/profile values in URLs or analytics.
