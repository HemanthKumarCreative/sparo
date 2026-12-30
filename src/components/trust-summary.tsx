"use client"
import { TrustSkeleton } from "./screen-skeletons"
import { useCallback, useEffect, useRef, useState } from "react"
import type { TrustSummary } from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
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
  session: RiderSession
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
      <h3 className="sr-only">Trust summary</h3>
      <p className="field-help">
        {isDemoMode() && "Demo data only. "}
        Based on completed trips. This does not verify identity or background.
      </p>
      {!summary && (busy || (!message && active && state === "ready")) && <TrustSkeleton />}
      {summary && (
        <dl className="trust-stats">
          <div>
            <dt>Rider status</dt>
            <dd>{labelText[summary.label]}</dd>
          </div>
          <div>
            <dt>Completed trips</dt>
            <dd>{summary.completedTrips}</dd>
          </div>
          <div>
            <dt>Trust score</dt>
            <dd>{summary.trustScore}</dd>
          </div>
          <div>
            <dt>History</dt>
            <dd>{summary.historyStatus === "AVAILABLE" ? "Available" : "Temporarily unavailable"}</dd>
          </div>
        </dl>
      )}
      <Button
        type="button"
        emphasis="outline"
        busy={busy}
        disabled={!active || state !== "ready"}
        onClick={() => void refresh()}
      >
        Refresh trust
      </Button>
      {message && <Status error>{message}</Status>}
    </section>
  )
}
