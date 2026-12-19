import { pointSchema, type Point } from "../contracts/schemas"
import { DEMO_CURRENT_LOCATION, isDemoMode } from "./demo/mode"

export class LocationError extends Error {
  constructor(
    readonly code:
      | "DENIED"
      | "UNAVAILABLE"
      | "TIMEOUT"
      | "ABORTED"
      | "INSECURE",
  ) {
    super(code)
  }
}

export interface Observation {
  point: Point
  accuracyM: number | null
  source: "BROWSER"
  observedAt: string
}

export const canUseBrowserLocation = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  typeof navigator !== "undefined" &&
  !!navigator.geolocation

function observation(
  lat: number,
  lng: number,
  accuracy: number | null,
  time = Date.now(),
): Observation {
  const point = pointSchema.safeParse({ lat, lng })
  if (
    !point.success ||
    !Number.isFinite(time) ||
    Date.now() - time > 60000 ||
    time > Date.now() + 5000
  )
    throw new LocationError("UNAVAILABLE")
  return {
    point: point.data,
    accuracyM:
      accuracy !== null &&
      Number.isFinite(accuracy) &&
      accuracy >= 0 &&
      accuracy <= 20_000_000
        ? accuracy
        : null,
    source: "BROWSER",
    observedAt: new Date(time).toISOString(),
  }
}

function bounded<T>(
  signal: AbortSignal,
  ms: number,
  start: (
    resolve: (value: T) => void,
    reject: (error: LocationError) => void,
  ) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false
    const settle = (value: T | LocationError) => {
        if (done) return
        done = true
        clearTimeout(timer)
        signal.removeEventListener("abort", abort)
        if (value instanceof LocationError) reject(value)
        else resolve(value)
      },
      abort = () => settle(new LocationError("ABORTED")),
      timer = setTimeout(() => settle(new LocationError("TIMEOUT")), ms)
    signal.addEventListener("abort", abort, { once: true })
    if (signal.aborted) return abort()
    try {
      start(settle, settle)
    } catch {
      settle(new LocationError("UNAVAILABLE"))
    }
  })
}

export async function locate(
  signal: AbortSignal,
  { automatic = false }: { automatic?: boolean } = {},
): Promise<Observation> {
  // Demo: fixed “device GPS” at Innovative Multiplex Marathahalli — no browser prompt.
  if (isDemoMode()) {
    void automatic
    if (signal.aborted) throw new LocationError("ABORTED")
    return observation(
      DEMO_CURRENT_LOCATION.point.lat,
      DEMO_CURRENT_LOCATION.point.lng,
      18,
    )
  }
  // Browsers only expose GPS on secure contexts (HTTPS or localhost).
  // Phone access via http://192.168.x.x is denied and used to look like “Location off”.
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new LocationError("INSECURE")
  }
  if (!navigator.geolocation) throw new LocationError("UNAVAILABLE")
  return bounded<Observation>(signal, 8500, (resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (position) => {
        try {
          resolve(
            observation(
              position.coords.latitude,
              position.coords.longitude,
              position.coords.accuracy,
              position.timestamp,
            ),
          )
        } catch {
          reject(new LocationError("UNAVAILABLE"))
        }
      },
      (error) =>
        reject(
          new LocationError(
            error.code === 1
              ? "DENIED"
              : error.code === 3
                ? "TIMEOUT"
                : "UNAVAILABLE",
          ),
        ),
      {
        enableHighAccuracy: !automatic,
        maximumAge: automatic ? 60_000 : 0,
        timeout: 8000,
      },
    ),
  )
}

export function locationErrorText(error: unknown) {
  if (
    (error instanceof LocationError && error.code === "INSECURE") ||
    (typeof window !== "undefined" && !window.isSecureContext)
  ) {
    return "Current location needs HTTPS or localhost. On this phone HTTP address, search a place or drop a pin on the map."
  }
  if (error instanceof LocationError && error.code === "DENIED")
    return "Location permission is blocked for this site. Allow it in browser settings, or search a place / drop a pin."
  if (error instanceof LocationError && error.code === "TIMEOUT")
    return "Your location took too long. Try again or search for a place."
  return "Your device couldn’t provide a current location. Search for a place or drop a pin on the map."
}
