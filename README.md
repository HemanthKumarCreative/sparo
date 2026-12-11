# costride-web

Standalone Progressive Web App for CoStride riders. Phone OTP sign-in replaces the Telegram Mini App shell; shared API contracts live in `src/contracts`.

## Requirements

- Node.js 20+
- [pnpm](https://pnpm.io/)
- A running [costride-api](https://github.com/) (or compatible backend) with OTP auth at `/api/auth/otp/request` and `/api/auth/otp/verify`

## Setup

```bash
pnpm install
cp .env.example .env.local
```

Edit `.env.local` and set `NEXT_PUBLIC_API_ORIGIN` to your API origin (scheme + host + port, no path), for example:

```env
NEXT_PUBLIC_API_ORIGIN=http://127.0.0.1:4000
```

The web app calls the API directly (no `/api` proxy). Map tiles and CSP `connect-src` are configured in `next.config.mjs`; socket.io uses the same origin.

## Development

```bash
pnpm dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Sign in with a phone number that your API accepts; sessions are held in memory in the tab only.

### Demo mode (no API)

Set in `.env.local`:

```env
NEXT_PUBLIC_DEMO_MODE=true
```

Restart the Next.js server. The PWA uses in-memory fixtures — no OTP SMS, REST, or Socket.IO calls. Sign in with any +91 number and code `000000` (any 4–8 digit code also works). A banner confirms demo mode is on.

## Production build

```bash
pnpm build
pnpm start
```

Production builds register `public/sw.js` for a minimal installable shell (no API or socket caching).

## Contracts

Domain types and Zod schemas are vendored under `src/contracts` and imported as `@costride/shared` via `tsconfig` paths. `CONTRACT_VERSION` in `src/contracts/index.ts` tracks the bundle version. Keep in sync with `costride-api` — see `CONTRACTS.md`.

## E2E auth fixture

Playwright helpers: `tests/e2e/fixtures/otp-auth.ts` mocks OTP request/verify and `/api/me` so UI tests do not need SMS.

## Git remotes

Local git history only until you create a remote:

```bash
gh repo create costride-web --private --source=. --remote=origin --push
```

## Map worker

`pnpm dev` / `pnpm build` run `scripts/prepare-map.mjs` to copy the MapLibre worker into `public/vendor/`.