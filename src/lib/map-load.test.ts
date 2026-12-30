import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { mapLoadTimeoutMs, mapRetryDelayMs, watchMapLoad, type MapLoadStatus } from "./map-load"

const source = { sourceId: "base", source: { type: "vector" } }
const tile = { ...source, tile: {} }
const error = { message: "Request failed" }

const setup = (attempt = 1) => {
  const listeners = new Map<string, (event: object) => void>()
  const statuses: MapLoadStatus[] = []
  const retry = vi.fn()
  const load = watchMapLoad({ onStatus: (status) => statuses.push(status), retry, attempt })
  load.attach({ on: (type, listener) => listeners.set(type, listener) })
  return {
    load,
    retry,
    status: () => statuses.at(-1),
    emit: (type: string, event: object = {}) => listeners.get(type)?.(event),
  }
}

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

it("keeps the map when a sprite or a single tile fails", () => {
  const map = setup()
  map.emit("style.load")
  map.emit("error", { error })
  map.emit("error", { ...tile, error })
  map.emit("sourcedata", tile)
  map.emit("load")
  expect(map.status()).toBe("ready")
  map.emit("error", { ...tile, error })
  expect(map.status()).toBe("ready")
})

it("accepts a style without tile sources", () => {
  const map = setup()
  map.emit("style.load")
  map.emit("load")
  expect(map.status()).toBe("ready")
})

it("fails when no basemap tiles load", () => {
  for (const failure of [source, tile]) {
    const map = setup()
    map.emit("style.load")
    map.emit("error", { ...failure, error })
    map.emit("sourcedata", { sourceId: "route", source: { type: "geojson" }, tile: {} })
    map.emit("load")
    expect(map.status()).toBe("failed")
  }
})

it("fails at once when the style or worker cannot load", () => {
  const style = setup()
  style.emit("error", { error })
  expect(style.status()).toBe("failed")
  const worker = setup()
  worker.emit("style.load")
  worker.emit("error", { error: { message: "Worker failed to load. Check that the worker URL is correct." } })
  expect(worker.status()).toBe("failed")
})

it("retries the first failure automatically", () => {
  const map = setup(0)
  map.emit("error", { error })
  expect(map.status()).toBe("loading")
  map.emit("style.load")
  vi.advanceTimersByTime(mapRetryDelayMs)
  expect(map.retry).toHaveBeenCalledOnce()
})

it("reports missing graphics support without retrying", () => {
  const onStatus = vi.fn()
  const onGraphicsFailure = vi.fn()
  const retry = vi.fn()
  const load = watchMapLoad({ onStatus, onGraphicsFailure, retry, attempt: 0 })
  load.fail(Object.assign(new Error("WebGL2 is required"), { name: "GPUInitializationError" }))
  vi.advanceTimersByTime(mapRetryDelayMs)
  expect(onStatus).toHaveBeenLastCalledWith("failed")
  expect(onGraphicsFailure).toHaveBeenCalledOnce()
  expect(retry).not.toHaveBeenCalled()
})

it("recovers when a slow map finishes after the timeout", () => {
  const map = setup()
  vi.advanceTimersByTime(mapLoadTimeoutMs)
  expect(map.status()).toBe("failed")
  map.emit("style.load")
  map.emit("load")
  expect(map.status()).toBe("ready")
})

it("stays quiet after stopping", () => {
  const map = setup(0)
  map.load.stop()
  map.load.fail()
  map.emit("load")
  vi.advanceTimersByTime(mapLoadTimeoutMs)
  expect(map.status()).toBe("loading")
  expect(map.retry).not.toHaveBeenCalled()
})
