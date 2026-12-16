"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import type { TrustSummary } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { Button, Status } from "./ui"
import { isDemoMode } from "../lib/demo/mode"

const labelText: Record<TrustSummary["label"], string> = {
  NEW_RIDER: "New rider",
  ESTABLISHED: "Established rider",
}

export function TrustSummaryPanel({
  session,
  active,
}: {
  session: ReturnType<typeof useRiderSession>
  active: boolean
}) {
  const { api, state } = session
  const [summary, setSummary] = useState<TrustSummary | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)

  const refresh = useCallback(async () => {
    if (!active || state !== "ready") return
    setBusy(true)
    setMessage("")
    try {
      const data = await api.trustSummary()
      if (!mounted.current) return
      setSummary(data)
    } catch (error) {
      if (!mounted.current) return
      setSummary(null)
      setMessage(errorText(error))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }, [active, api, state])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (active && state === "ready") void refresh()
  }, [active, state, refresh])

  return (
    <section aria-label="Trust summary" className="trust-section">
      <h3>Trust summary</h3>
      {isDemoMode() && <p className="field-help">Demo data: these values do not describe a real rider.</p>}
      <p className="field-help">
        Aggregated from completed trips. This is not an identity or background
        check.
      </p>
      <Button
        type="button"
        emphasis="outline"
        busy={busy}
        disabled={!active || state !== "ready"}
        onClick={() => void refresh()}
      >
        Refresh trust
      </Button>
      {summary && (
        <ul className="request-list">
          <li className="match-card">
            <p>
              Label: <strong>{labelText[summary.label]}</strong>
            </p>
            <p>Completed trips: {summary.completedTrips}</p>
            <p>Trust score: {summary.trustScore}</p>
            <p>
              History:{" "}
              {summary.historyStatus === "AVAILABLE"
                ? "available"
                : "temporarily unavailable"}
            </p>
          </li>
        </ul>
      )}
      {message && <Status error>{message}</Status>}
    </section>
  )
}
