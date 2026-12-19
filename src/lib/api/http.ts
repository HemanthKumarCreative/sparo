import { getPublicApiOrigin } from "../api-origin"
import { ApiError } from "./errors"

export type RequestOptions = {
  method?: string
  body?: unknown
  key?: string
  signal?: AbortSignal
}

export const apiUrl = (path: string) => getPublicApiOrigin() + "/api/" + path

export async function sendRequest(path: string, token?: string, options: RequestOptions = {}) {
  const timeout = new AbortController()
  // Live match search can fan out several OSRM ordered routes.
  const timeoutMs = path === "routes/search" ? 25000 : 12000
  const timer = setTimeout(() => timeout.abort(), timeoutMs)
  const parts = [timeout.signal]
  if (options.signal) parts.unshift(options.signal)
  const signal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any(parts)
      : timeout.signal
  try {
    return await fetch(apiUrl(path), {
      method: options.method ?? "GET",
      signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers: {
        // Free ngrok serves an HTML interstitial for browser GETs unless skipped.
        "ngrok-skip-browser-warning": "1",
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.key ? { "Idempotency-Key": options.key } : {}),
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    })
  } catch {
    throw new ApiError(
      options.signal?.aborted ? "ABORTED" : "NETWORK_UNCERTAIN",
      0,
    )
  } finally {
    clearTimeout(timer)
  }
}
