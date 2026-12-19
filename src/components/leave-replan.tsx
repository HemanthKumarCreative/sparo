"use client"
import { createId } from "@/lib/id"
import { useState } from "react"
import type { MemberPool } from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { Button, Status } from "./ui"

export function LeaveReplan({
  pool,
  session,
  active,
  onChanged,
}: {
  pool: MemberPool
  session: RiderSession
  active: boolean
  onChanged: () => Promise<void>
}) {
  const { api, fail, state, profile } = session
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const booked = !!pool.booker_id
  const disabled = !active || busy || state !== "ready"
  const needsReplan = pool.plan_state === "NEEDS_REPLAN"
  const awaitingConsent = pool.plan_state === "AWAITING_CONSENT"
  const isHost = pool.host_id === profile?.id
  const runReplan = async (rematch: boolean) => {
    if (disabled || !isHost || !needsReplan) return
    setBusy(true)
    setMessage("")
    try {
      await api.replanPool(
        pool.id,
        pool.version,
        rematch,
        createId(),
        AbortSignal.timeout(12000),
      )
      await onChanged()
    } catch (error) {
      fail(error)
      setMessage(errorText(error))
    } finally {
      setBusy(false)
    }
  }
  const runConsent = async (decision: "ACCEPT" | "DECLINE") => {
    if (disabled || !awaitingConsent || !pool.route) return
    setBusy(true)
    setMessage("")
    try {
      await api.planConsent(
        pool.id,
        pool.version,
        pool.route_version,
        decision,
        createId(),
        AbortSignal.timeout(12000),
      )
      await onChanged()
    } catch (error) {
      fail(error)
      setMessage(errorText(error))
    } finally {
      setBusy(false)
    }
  }
  if (booked && pool.status !== "CANCELLED")
    return (
      <Status>
        A booker is assigned or the cab is confirmed. Leave the pool only after
        booking reconciliation, or use travel controls during the journey.
      </Status>
    )
  return (
    <section aria-label="Membership changes" className="leave-replan">
      <h3>Membership changes</h3>
      {message && <Status error>{message}</Status>}
      {needsReplan && isHost && (
        <>
          <p className="field-help">
            Propose a new route for remaining riders. A sole rider must confirm rematching.
          </p>
          <Button
            type="button"
            disabled={disabled}
            onClick={() => void runReplan(pool.riders.length === 1)}
          >
            {pool.riders.length === 1 ? "Rematch as solo listing" : "Propose replacement route"}
          </Button>
        </>
      )}
      {needsReplan && !isHost && (
        <Status>Waiting for the host to propose a replacement route.</Status>
      )}
      {awaitingConsent && (
        <>
          {pool.route ? (
            <p className="field-help">Review the proposed route before the pool can continue.</p>
          ) : (
            <Status>Refresh the ride to load the proposed route before responding.</Status>
          )}
          <Button
            type="button"
            disabled={disabled || !pool.route}
            onClick={() => void runConsent("ACCEPT")}
          >
            Accept proposed route
          </Button>
          <Button
            type="button"
            emphasis="outline"
            disabled={disabled || !pool.route}
            onClick={() => void runConsent("DECLINE")}
          >
            Decline proposed route
          </Button>
        </>
      )}
    </section>
  )
}
