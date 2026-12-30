import type { Map as LibreMap } from "maplibre-gl"

export type MapLoadStatus = "loading" | "ready" | "failed"

export const graphicsFailureMessage =
  "Your browser’s graphics support is off. Restart the browser or turn on graphics acceleration to see the map."

// MapLibre throws this when the browser cannot create a WebGL2 context.
const isGraphicsFailure = (error: unknown) =>
  error instanceof Error && error.name === "GPUInitializationError"

type MapLoadEvent = {
  sourceId?: string
  source?: { type?: string }
  tile?: unknown
  error?: { message?: string }
}

type MapLoadEventName = "style.load" | "sourcedata" | "error" | "load"

export type LoadableMap = {
  on: (type: MapLoadEventName, listener: (event: MapLoadEvent) => void) => unknown
}

type MapLoadOptions = {
  onStatus: (status: MapLoadStatus) => void
  onGraphicsFailure?: () => void
  /** Recreates the map. Used for one automatic retry and after reconnecting. */
  retry: () => void
  /** Zero on the first attempt. Only that attempt retries automatically. */
  attempt: number
}

export const mapLoadTimeoutMs = 15_000
export const mapLoadLimitMs = 40_000
export const mapRetryDelayMs = 1_000

const isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden"
// Route overlays are GeoJSON and say nothing about the basemap.
const isBasemap = (event: MapLoadEvent) => !!event.sourceId && event.source?.type !== "geojson"

/**
 * Tracks whether a MapLibre map becomes usable. A missing style, a dead
 * worker or a basemap with no tiles at all is a failure. A single missing
 * tile or sprite is not, and a map that finishes after the timeout recovers.
 */
export const watchMapLoad = ({ onStatus, onGraphicsFailure, retry, attempt }: MapLoadOptions) => {
  let stopped = false
  let settled = false
  let failed = false
  let styleLoaded = false
  let sourceFailed = false
  let tileLoaded = false
  let deadline = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const report = (status: MapLoadStatus) => {
    failed = status === "failed"
    onStatus(status)
  }
  const clear = () => {
    clearTimeout(timer)
    timer = undefined
  }
  // Background tabs pause rendering, so the clock only runs while visible.
  const arm = () => {
    // Once settled, `timer` may hold the pending retry.
    if (stopped || settled || failed) return
    clear()
    if (isHidden()) return
    deadline ||= Date.now() + mapLoadLimitMs
    const delay = Math.max(0, Math.min(mapLoadTimeoutMs, deadline - Date.now()))
    timer = setTimeout(() => report("failed"), delay)
  }
  const handleVisibility = () => {
    deadline = 0
    arm()
  }
  const handleOnline = () => {
    if (!stopped && failed) retry()
  }
  const fail = (error?: unknown) => {
    if (stopped || settled) return
    settled = true
    clear()
    // Recreating the map cannot bring back missing graphics support.
    if (isGraphicsFailure(error)) {
      onGraphicsFailure?.()
      return report("failed")
    }
    if (attempt === 0 && !failed) {
      timer = setTimeout(retry, mapRetryDelayMs)
      return
    }
    report("failed")
  }

  const handleStyleLoad = () => {
    styleLoaded = true
    arm()
  }
  const handleSourceData = (event: MapLoadEvent) => {
    if (settled || !event.tile || !isBasemap(event)) return
    tileLoaded = true
    arm()
  }
  const handleError = (event: MapLoadEvent) => {
    if (settled || stopped) return
    if (!styleLoaded || event.error?.message?.startsWith("Worker failed to load")) return fail()
    // Sprites, glyphs and single tiles are optional. Judge the result on load.
    if (isBasemap(event)) sourceFailed = true
  }
  const handleLoad = () => {
    if (settled || stopped) return
    if (sourceFailed && !tileLoaded) return fail()
    settled = true
    clear()
    report("ready")
  }

  if (typeof document !== "undefined") document.addEventListener("visibilitychange", handleVisibility)
  if (typeof window !== "undefined") window.addEventListener("online", handleOnline)
  report("loading")
  arm()

  return {
    attach: (map: LibreMap | LoadableMap) => {
      const target = map as LoadableMap
      target.on("style.load", handleStyleLoad)
      target.on("sourcedata", handleSourceData)
      target.on("error", handleError)
      target.on("load", handleLoad)
    },
    fail,
    stop: () => {
      stopped = true
      clear()
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", handleVisibility)
      if (typeof window !== "undefined") window.removeEventListener("online", handleOnline)
    },
  }
}
