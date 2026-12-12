"use client"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react"
import type { LocationDraft } from "@costride/shared"
import { locate } from "./location"

const isEmptyPickup = (value: LocationDraft) =>
  !value.point &&
  !value.query &&
  !value.latitude &&
  !value.longitude &&
  !value.landmark

export function useAutomaticPickup({
  enabled,
  value,
  attempted,
  onChange,
}: {
  enabled: boolean
  value: LocationDraft
  attempted: RefObject<boolean>
  onChange: (value: LocationDraft) => void
}) {
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState("")
  const active = useRef<AbortController | null>(null),
    latest = useRef(value),
    change = useRef(onChange)
  latest.current = value
  change.current = onChange
  const snapshot = JSON.stringify(value)
  const cancel = useCallback(() => {
    attempted.current = true
    active.current?.abort()
    active.current = null
    setPending(false)
    setMessage("")
  }, [attempted])
  useEffect(() => {
    const initial = latest.current
    if (!enabled || attempted.current || !isEmptyPickup(initial)) return
    const controller = new AbortController()
    let cancelled = false
    // Defer until mount effects settle (including React's development remount).
    const timer = setTimeout(() => {
      if (
        cancelled ||
        attempted.current ||
        controller.signal.aborted ||
        document.hidden
      )
        return
      attempted.current = true
      active.current = controller
      setPending(true)
      setMessage("")
      void locate(controller.signal, { automatic: true })
        .then((observation) => {
          if (
            cancelled ||
            controller.signal.aborted ||
            document.hidden
          ) {
            return
          }
          if (JSON.stringify(latest.current) !== snapshot) return
          const observedAt = observation.observedAt
          change.current({
            ...initial,
            point: observation.point,
            source: observation.source,
            latitude: String(observation.point.lat),
            longitude: String(observation.point.lng),
            accuracyM: observation.accuracyM,
            observedAt,
            landmark: "",
            query: initial.query,
            // Default pickup: current location until the rider searches or moves the pin.
            confirmedAt: observedAt,
          })
          setMessage("")
        })
        .catch(() => {
          // Silent fallback: map + search stay available. Surface errors only
          // when the rider taps the locate control.
          if (cancelled || controller.signal.aborted) return
          setMessage("")
        })
        .finally(() => {
          if (active.current === controller) {
            active.current = null
            setPending(false)
          }
        })
    }, 0)
    const visibility = () => {
      if (document.hidden) cancel()
    }
    document.addEventListener("visibilitychange", visibility)
    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
      document.removeEventListener("visibilitychange", visibility)
      if (active.current === controller) {
        active.current = null
        setPending(false)
      }
    }
  }, [enabled, attempted, snapshot, cancel])
  return { pending, message, cancel }
}
