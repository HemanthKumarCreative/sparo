"use client"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
import type { BookingView } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { localTimestamp } from "../lib/time-zone"
import { Button, FormField, Status } from "./ui"

export function BookingPanel({
  poolId,
  version,
  session,
  active,
  timeZone,
  departureEnd,
  onChanged,
}: {
  poolId: string
  version: number
  session: ReturnType<typeof useRiderSession>
  active: boolean
  timeZone: string
  departureEnd: string
  onChanged: () => Promise<void>
}) {
  const { api, fail, state, profile } = session
  const actor = profile?.id ?? ""
  const [booking, setBooking] = useState<BookingView | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [plate, setPlate] = useState("")
  const [model, setModel] = useState("")
  const [provider, setProvider] = useState("")
  const write = useRef<AbortController | null>(null)

  const reload = useCallback(() => {
    if (state !== "ready") return
    const controller = new AbortController()
    setBusy(true)
    setMessage("")
    void (async () => {
      try {
        const view = await api.poolBooking(poolId, controller.signal)
        if (controller.signal.aborted) return
        setBooking(view)
      } catch (error) {
        if (controller.signal.aborted) return
        fail(error)
        setBooking(null)
        setMessage(errorText(error))
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    })()
  }, [state, api, poolId, fail])

  useEffect(() => {
    if (state !== "ready") return
    const controller = new AbortController()
    let cancelled = false
    setBusy(true)
    setMessage("")
    void (async () => {
      try {
        const view = await api.poolBooking(poolId, controller.signal)
        if (cancelled || controller.signal.aborted) return
        setBooking(view)
      } catch (error) {
        if (cancelled || controller.signal.aborted) return
        fail(error)
        setBooking(null)
        setMessage(errorText(error))
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [state, api, poolId, version, fail])

  const mutate = async (body: unknown, onSuccess?: () => void) => {
    if (write.current || state !== "ready" || !booking) return
    const controller = new AbortController()
    write.current = controller
    setBusy(true)
    setMessage("")
    try {
      await api.updateBooking(poolId, body, createId(), controller.signal)
      if (controller.signal.aborted) return
      onSuccess?.()
      await onChanged()
      reload()
    } catch (error) {
      if (controller.signal.aborted) return
      fail(error)
      setMessage(errorText(error))
    } finally {
      if (write.current === controller) {
        write.current = null
        setBusy(false)
      }
    }
  }

  const confirmCab = async () => {
    if (write.current || state !== "ready" || !booking) return
    const controller = new AbortController()
    write.current = controller
    setBusy(true)
    setMessage("")
    try {
      await api.confirmCab(
        poolId,
        {
          expectedVersion: booking.version,
          plate: plate.trim(),
          model: model.trim(),
          provider: provider.trim(),
          etaAt: new Date().toISOString(),
          bookingConfirmed: true,
        },
        createId(),
        controller.signal,
      )
      if (controller.signal.aborted) return
      await onChanged()
      reload()
    } catch (error) {
      if (controller.signal.aborted) return
      fail(error)
      setMessage(errorText(error))
    } finally {
      if (write.current === controller) {
        write.current = null
        setBusy(false)
      }
    }
  }

  if (!booking && busy) {
    return (
      <section className="overview-section booking-panel" aria-label="Cab booking">
        <Status>Loading booking details…</Status>
      </section>
    )
  }

  if (!booking) {
    return (
      <section className="overview-section booking-panel" aria-label="Cab booking">
        <header className="overview-section-head">
          <div className="overview-section-copy">
            <h3>Cab booking</h3>
            <p className="overview-section-meta">Could not load booking</p>
          </div>
        </header>
        <Status error={!!message}>
          {message || "Could not load booking details."}
        </Status>
        <Button
          type="button"
          emphasis="outline"
          className="booking-panel-cta"
          disabled={state !== "ready" || busy}
          onClick={() => reload()}
        >
          Retry
        </Button>
      </section>
    )
  }

  const ownerName =
    booking.members.find((m) => m.id === booking.bookerId)?.displayName ??
    "Unassigned"
  const claimBlocked = !booking.bookerId && !booking.canClaim
  const departureClosed = Date.parse(departureEnd) <= Date.now()
  const leadLabel =
    booking.bookerId === actor ? "You" : booking.bookerId ? ownerName : "Unassigned"
  const sectionMeta = booking.cab
    ? "Cab details reported"
    : booking.canManage
      ? "Enter cab details after you book outside Sparo"
      : booking.canClaim
        ? "Claim if you will book the cab"
        : booking.bookerId
          ? "Waiting for the booking lead"
          : "Booking lead not assigned yet"

  return (
    <section className="overview-section booking-panel" aria-label="Cab booking">
      <header className="overview-section-head">
        <div className="overview-section-copy">
          <h3>Cab booking</h3>
          <p className="overview-section-meta">{sectionMeta}</p>
        </div>
        <span
          className="overview-chip overview-chip--accent booking-lead-chip"
          title={`Booking lead: ${leadLabel}`}
        >
          Lead · {leadLabel}
        </span>
      </header>

      {message ? <Status error>{message}</Status> : null}

      {!booking.bookerId ? (
        <p className="overview-body">
          No one has claimed booking responsibility yet.
        </p>
      ) : null}

      {booking.suggestedBookerId &&
      !booking.bookerId &&
      booking.members.length > 1 ? (
        <p className="field-help">
          Suggested booker:{" "}
          {
            booking.members.find((m) => m.id === booking.suggestedBookerId)
              ?.displayName
          }
          {" · "}
          {booking.suggestionReason === "FINAL_DROP"
            ? "final drop-off"
            : "longest solo route"}
          . Suggestion only — claim explicitly if you will book.
        </p>
      ) : null}

      {!booking.bookerId && booking.members.length === 1 ? (
        <p className="field-help">
          You are the only rider. Claim booking to enter cab details and the
          fare.
        </p>
      ) : null}

      {booking.cab ? (
        <dl className="booking-cab-summary" aria-label="Reported cab details">
          <div>
            <dt>Number plate</dt>
            <dd>{booking.cab.plate}</dd>
          </div>
          <div>
            <dt>Vehicle model</dt>
            <dd>{booking.cab.model}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>{booking.cab.provider}</dd>
          </div>
        </dl>
      ) : null}

      {booking.canClaim ? (
        <Button
          type="button"
          className="booking-panel-cta"
          disabled={!active || busy}
          onClick={() =>
            void mutate({ action: "CLAIM", expectedVersion: booking.version })
          }
        >
          Claim booking responsibility
        </Button>
      ) : null}

      {claimBlocked ? (
        <Status error>
          {departureClosed && booking.status === "OPEN"
            ? `Pickup window closed at ${localTimestamp(departureEnd, timeZone)}. Claim is unavailable — plan a new ride.`
            : "Booking claim is unavailable right now. Refresh the ride, then try again."}
        </Status>
      ) : null}

      {booking.canManage && !booking.cab ? (
        <div className="cab-form">
          <h4>Report cab details</h4>
          <FormField
            id="cab-plate"
            label="Number plate"
            hint="As shown in the cab app."
          >
            <input
              id="cab-plate"
              value={plate}
              autoComplete="off"
              autoCapitalize="characters"
              onChange={(e) => setPlate(e.target.value)}
              aria-describedby="cab-plate-help"
            />
          </FormField>
          <FormField
            id="cab-model"
            label="Vehicle model"
            hint="Example: Swift Dzire."
          >
            <input
              id="cab-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              aria-describedby="cab-model-help"
            />
          </FormField>
          <FormField
            id="cab-provider"
            label="Provider / service"
            hint="Example: Uber, Ola, Rapido."
          >
            <input
              id="cab-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              aria-describedby="cab-provider-help"
            />
          </FormField>
          <Button
            type="button"
            className="booking-panel-cta"
            disabled={
              !active ||
              busy ||
              !plate.trim() ||
              !model.trim() ||
              !provider.trim()
            }
            onClick={() => void confirmCab()}
          >
            Confirm cab booked
          </Button>
        </div>
      ) : null}

    </section>
  )
}
