const DEFAULT_ORIGIN = "http://127.0.0.1:4000"

/** Browser and client bundles: set `NEXT_PUBLIC_API_ORIGIN` in `.env.local`. */
export const getPublicApiOrigin = () =>
  process.env.NEXT_PUBLIC_API_ORIGIN?.replace(/\/$/, "") ?? DEFAULT_ORIGIN

/** Server components / build: prefers public env, then legacy `COSTRIDE_API_ORIGIN`. */
export const getApiOrigin = () =>
  process.env.NEXT_PUBLIC_API_ORIGIN?.replace(/\/$/, "") ??
  process.env.COSTRIDE_API_ORIGIN?.replace(/\/$/, "") ??
  DEFAULT_ORIGIN