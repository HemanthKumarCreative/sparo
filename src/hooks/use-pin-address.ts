import { useEffect, useState } from "react"
import type { Point } from "@costride/shared"
import { ApiError, type RiderApi } from "../lib/api"
import { readableAddress } from "../lib/place-label"

type PinAddress =
  | { status: "idle" | "loading" | "empty" }
  | { status: "ready"; label: string; credits: string[] }
  | { status: "failed"; busy: boolean }

type Lookup = { key: string; address: PinAddress }

const lookupDelayMs = 400

/** Looks up the address under a pin. Results stay in memory for that pin only. */
export const usePinAddress = ({
  api,
  fail,
  point,
  enabled,
}: {
  api: RiderApi
  fail: (error: unknown) => void
  point: Point | null
  enabled: boolean
}) => {
  const [attempt, setAttempt] = useState(0)
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const lat = point?.lat
  const lng = point?.lng
  const key = `${lat},${lng},${attempt}`

  useEffect(() => {
    if (!enabled || lat === undefined || lng === undefined) return
    const controller = new AbortController()
    const settle = (address: PinAddress) => {
      if (!controller.signal.aborted) setLookup({ key, address })
    }
    const timer = setTimeout(() => {
      api.reversePlace({ lat, lng }, controller.signal).then(
        (response) => {
          const label = response.results.map((place) => readableAddress(place.label)).find(Boolean)
          settle(label ? { status: "ready", label, credits: response.attributionHtml } : { status: "empty" })
        },
        (caught: unknown) => {
          if (controller.signal.aborted) return
          fail(caught)
          settle({ status: "failed", busy: caught instanceof ApiError && caught.status === 429 })
        },
      )
    }, lookupDelayMs)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [api, fail, enabled, lat, lng, key])

  const address: PinAddress = !enabled || !point
    ? { status: "idle" }
    : lookup?.key === key ? lookup.address : { status: "loading" }
  return { address, retry: () => setAttempt((n) => n + 1) }
}
