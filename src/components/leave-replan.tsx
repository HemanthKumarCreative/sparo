"use client"
import { createId } from "@/lib/id"
import { useState } from "react"
import type { MemberPool } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { Button, Status } from "./ui"

export function LeaveReplan({
  pool,
  session,
  active,
  onChanged,
}: {
  pool: MemberPool
  session: ReturnType<typeof useRiderSession>
  active: boolean
  onChanged: () => Promise<void>
}) {
  const { api, fail, state, profile } = session
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState("")
  const booked = !!pool.booker_id
  const canLeave =
    !booked && ["OPEN", "LOCKED"].includes(pool.status) && pool.plan_state === "CURRENT"
  const needsReplan = pool.plan_state === "NEEDS_REPLAN"
  const awaitingConsent = pool.plan_state === "AWAITING_CONSENT"
  const isHost = pool.host_id === profile?.id
  const runLeave = async () => {
    if (!canLeave || busy || state !== "ready") return
    setBusy(true)
    setMessage("")
    try {
      await api.leavePool(
        pool.id,
        pool.version,
        reason.trim(),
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
  const runReplan = async (rematch: boolean) => {
    if (!isHost || !needsReplan || busy || state !== "ready") return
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
    if (!awaitingConsent || busy || state !== "ready" || !pool.route) return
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
    <section aria-label="Leave or replan" className="leave-replan">
      <h3>Membership changes</h3>
      {message && <Status error>{message}</Status>}
      {canLeave && (
        <>
          <label>
            Optional reason
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          </label>
          <Button
            type="button"
            intent="danger"
            emphasis="outline"
            disabled={!active || busy}
            onClick={() => void runLeave()}
          >
            Leave this pool
          </Button>
        </>
      )}
      {needsReplan && isHost && (
        <>
          <p className="field-help">
            Propose a new route for remaining riders. A sole rider must confirm rematching.
          </p>
          <Button
            type="button"
            disabled={!active || busy}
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
          <p className="field-help">Review the proposed route before the pool can continue.</p>
          <Button
            type="button"
            disabled={!active || busy}
            onClick={() => void runConsent("ACCEPT")}
          >
            Accept proposed route
          </Button>
          <Button
            type="button"
            emphasis="outline"
            disabled={!active || busy}
            onClick={() => void runConsent("DECLINE")}
          >
            Decline proposed route
          </Button>
        </>
      )}
    </section>
  )
}