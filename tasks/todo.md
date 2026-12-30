# Tasks: Install Savari as a real PWA

## Phase 1: Reliable prompt

### Task 1: Capture the install event early
- [x] An event fired before hydration is kept and later used by the button.
- [x] Works on `/`, `/app` and `/welcome`, including static production `/welcome`.
- Verify: e2e case that fires the event early. Files: `src/lib/pwa-install.js`, `src/app/layout.tsx`, `src/pages/_document.tsx`, `tests/e2e/install.spec.ts`. Depends on: none.

### Task 2: Shared install controller
- [x] Handles prompt, `navigator.install()`, quiet cancel, errors and repeat events.
- [x] Calls the browser API synchronously from the click and ignores double taps.
- Verify: `pnpm test:unit`. Files: `src/lib/pwa-install.js`, `src/lib/pwa-guide.ts`, `src/lib/pwa-guide.test.ts`. Depends on: 1.

### Task 3: Wire both buttons to the controller
- [x] Rider and marketing buttons behave the same.
- [x] A late prompt adds **Install now** to an open sheet.
- Verify: `pnpm test:e2e tests/e2e/install.spec.ts`. Files: `pwa-install-provider.tsx`, `pwa-install-hint.tsx`, `marketing-landing.tsx`, `src/lib/pwa-install.js`, `install.spec.ts`. Depends on: 2.

### Checkpoint
- [x] Tests and typecheck pass. A real Chrome prompt is captured across repeated reloads.

## Phase 2: Browser-specific guidance

### Task 4: Classify browsers and update steps
- [x] Each path in the plan has its own steps, at most three.
- Verify: `pnpm test:unit`. Files: `src/lib/pwa-install.js`, `src/lib/pwa-guide.ts`, `src/lib/pwa-guide.test.ts`. Depends on: 2.

### Task 5: Open in Chrome with shortcut fallback
- [x] The primary action targets `/app` in Chrome, with Copy link available.
- [x] The secondary action uses that browser's prompt or shows its steps.
- [x] Controls are at least 48px and use design tokens.
- Verify: e2e with Android user agents. Files: `src/lib/pwa-install.js`, `pwa-install-hint.tsx`, `marketing-landing.tsx`, stylesheet, `install.spec.ts`. Depends on: 3, 4.

### Checkpoint
- [x] Check the sheets in the browser at phone and desktop widths.

## Phase 3: Existing installs

### Task 6: Detect an installed app
- [x] Manifest includes the `webapp` entry and stays installable.
- [x] A detected install replaces the button. Unsupported or failing checks change nothing.
- Verify: e2e with a stubbed API. Files: `src/app/manifest.ts`, `src/lib/pwa-install.js`, `pwa-install-hint.tsx`, `install.spec.ts`. Depends on: 3.

## Phase 4: Verification and docs

### Task 7: Production checks and documentation
- [x] `scripts/validate-production-pwa.mjs` asserts that the real prompt is captured on `/`, `/app` and `/welcome`.
- [x] Update `docs/ui-ux-redesign/PWA-INSTALLATION.md` and `UX-CONTRACT.md`.
- Verify: `pnpm typecheck`, `pnpm test:unit`, `pnpm test:e2e`, `pnpm build`. Depends on: 5, 6.

### Checkpoint: real device (after deploy)
- [ ] Remove the old shortcut, install from Chrome on Android, and confirm Savari appears in Settings → Apps and `about://webapks`.
- [ ] Revisit in a tab and confirm the installed message.
