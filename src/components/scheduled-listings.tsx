"use client"
import { ScheduleSkeleton } from "./screen-skeletons"
import { useDeadlineClock } from "../lib/use-deadline-clock"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
import type { ScheduledListing } from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
import { errorText, isUncertainMutation } from "../lib/api"
import { pickupWindow } from "../lib/time-zone"
import { Button, ConfirmDialog, Status } from "./ui"
import dynamic from "next/dynamic"
import { ScreenLoading } from "./screen-loading"
import { scheduleLabels } from "../lib/schedule-labels"
import { activityRealtime } from "../lib/activity-realtime"
import { cn } from "@/lib/utils"

const ScheduleManage = dynamic(() => import("./schedule-manage").then(m => m.ScheduleManage), {
  loading: () => <ScreenLoading><ScheduleSkeleton /></ScreenLoading>,
})

const listingTone = (
  status: ScheduledListing["status"],
  expired: boolean,
) => {
  if (expired || status === "CANCELLED" || status === "EXPIRED") return "muted"
  if (status === "ACTIVATED") return "done"
  return "live"
}

export function ScheduledListings({
  session,
  active,
  timeZone,
  onSettled,
}: {
  session: RiderSession
  active: boolean
  timeZone: string
  /** Called once the first read succeeds or fails. */
  onSettled?: () => void
}) {
  const { api, state, fail } = session
  const [listings, setListings] = useState<ScheduledListing[]>([]),
    [loaded, setLoaded] = useState(false),
    [retried, setRetried] = useState(false),
    [truncated, setTruncated] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [target, setTarget] = useState<ScheduledListing | null>(null),
    [sending, setSending] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [dialogOpen, setDialogOpen] = useState(false),
    [cancelMessage, setCancelMessage] = useState(""),
    [manage, setManage] = useState<ScheduledListing | null>(null)
  const now = useDeadlineClock(active, listings.map(listing => Date.parse(listing.departure_end)))
  const returnTo = useRef<string | null>(null)
  useEffect(() => {
    if (!manage && returnTo.current && active && !busy) {
      document.getElementById(returnTo.current)?.focus()
      returnTo.current = null
    }
  }, [manage, active, busy])

  const read = useRef<AbortController | null>(null),
    write = useRef<AbortController | null>(null),
    mounted = useRef(true),
    pending = useRef<{ id: string; version: number; key: string } | null>(null)

  const refresh = useCallback(async () => {
    if (
      !active ||
      state !== "ready" ||
      read.current ||
      write.current ||
      pending.current
    )
      return
    const controller = new AbortController()
    read.current = controller
    setBusy(true)
    setMessage("")
    try {
      const result = await api.schedules(controller.signal)
      if (controller.signal.aborted || !mounted.current) return
      setListings(result.listings)
      setTruncated(result.truncated)
      setLoaded(true)
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        fail(error)
        setLoaded(false)
        setRetried(true)
        setListings([])
        setMessage(errorText(error))
      }
    } finally {
      if (read.current === controller) {
        read.current = null
        if (mounted.current) {
          setBusy(false)
          if (!controller.signal.aborted) onSettled?.()
        }
      }
    }
  }, [active, state, api, fail, onSettled])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      read.current?.abort()
      write.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!active || state !== "ready") {
      read.current?.abort()
      read.current = null
      setBusy(false)
      return
    }
    void refresh()
    const resume = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    const unsub = activityRealtime.subscribe((event) => {
      if (event.scopes.includes("schedules") || event.scopes.includes("rides"))
        void refresh()
    })
    document.addEventListener("visibilitychange", resume)
    return () => {
      unsub()
      document.removeEventListener("visibilitychange", resume)
      read.current?.abort()
      read.current = null
    }
  }, [active, state, refresh])

  async function cancel() {
    if (!active || state !== "ready" || write.current || !target) return
    pending.current ??= {
      id: target.id,
      version: target.version,
      key: createId(),
    }
    const command = pending.current,
      controller = new AbortController()
    write.current = controller
    read.current?.abort()
    read.current = null
    setBusy(false)
    setSending(true)
    setCancelMessage("")
    try {
      await api.cancelSchedule(
        command.id,
        command.version,
        command.key,
        controller.signal,
      )
      if (!mounted.current || controller.signal.aborted) return
      pending.current = null
      setUncertain(false)
      setDialogOpen(false)
      setTarget(null)
      write.current = null
      setSending(false)
      await refresh()
    } catch (error) {
      if (!mounted.current || controller.signal.aborted) return
      fail(error)
      const unknown = isUncertainMutation(error, uncertain)
      setUncertain(unknown)
      if (!unknown) {
        pending.current = null
        setDialogOpen(false)
        setTarget(null)
        write.current = null
        setSending(false)
        await refresh()
        setMessage(errorText(error))
      } else
        setCancelMessage(
          "Cancellation could not be confirmed. Retry the same cancellation to recover its result.",
        )
    } finally {
      if (write.current === controller) {
        write.current = null
        if (mounted.current) setSending(false)
      }
    }
  }

  if (manage)
    return (
      <ScheduleManage
        session={session}
        listing={manage}
        timeZone={timeZone}
        onClose={() => {
          returnTo.current = `manage-${manage.id}`
          setManage(null)
        }}
        onChanged={() => {
          void refresh()
        }}
      />
    )

  if (!loaded && !message && (!busy || !retried)) return null
  if (loaded && !listings.length && !message) return null

  return (
    <section aria-label="Scheduled trips" className="my-rides-section scheduled-trips">
      <div className="my-rides-section-head">
        <h2 className="my-rides-section-title">
          Scheduled
          {listings.length ? (
            <span className="my-rides-count">{listings.length}</span>
          ) : null}
        </h2>
        <Button
          type="button"
          emphasis="ghost"
          busy={busy}
          disabled={state !== "ready" || sending || !!pending.current}
          onClick={() => void refresh()}
        >
          Refresh
        </Button>
      </div>
      {message ? <Status error>{message}</Status> : null}
      {uncertain ? (
        <Status error>
          Schedule cancellation is unconfirmed.{" "}
          <Button
            type="button"
            emphasis="outline"
            onClick={() => setDialogOpen(true)}
          >
            Resolve
          </Button>
        </Status>
      ) : null}
      {truncated ? (
        <p className="field-help">Showing up to 100 upcoming listings.</p>
      ) : null}
      <ul className="ride-card-list">
        {listings.map((listing) => {
          const expired =
            ["OPEN", "RECONFIRMED"].includes(listing.status) &&
            Date.parse(listing.departure_end) <= now
          const canManage =
            !expired && ["OPEN", "RECONFIRMED"].includes(listing.status)
          return (
            <li
              key={listing.id}
              className={cn(
                "ride-card",
                "ride-card--static",
                `ride-card--${listingTone(listing.status, expired)}`,
              )}
            >
              <div className="ride-card-top">
                <span className="ride-card-status">
                  {expired ? "Pickup window ended" : scheduleLabels[listing.status]}
                </span>
              </div>
              <div className="ride-card-route">
                <p>
                  <span>From</span>
                  {listing.trip.pickup.label}
                </p>
                <p>
                  <span>To</span>
                  {listing.trip.drop.label}
                </p>
              </div>
              <div className="ride-card-facts">
                <span>
                  {pickupWindow(listing.departure_start, listing.departure_end, timeZone)}
                </span>
                <span>
                  {listing.trip.seatsNeeded}{" "}
                  {listing.trip.seatsNeeded === 1 ? "seat" : "seats"}
                </span>
                {listing.flight_number ? (
                  <span>Flight {listing.flight_number}</span>
                ) : null}
              </div>
              {canManage ? (
                <div className="ride-card-actions">
                  <Button
                    type="button"
                    emphasis="outline"
                    disabled={state !== "ready" || !!pending.current || busy}
                    id={`manage-${listing.id}`}
                    onClick={() => setManage(listing)}
                  >
                    Manage
                  </Button>
                  <Button
                    type="button"
                    emphasis="outline"
                    intent="danger"
                    disabled={state !== "ready" || !!pending.current || busy}
                    onClick={() => {
                      setTarget(listing)
                      setDialogOpen(true)
                      setCancelMessage("")
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={dialogOpen && !!target}
        onClose={() => {
          setDialogOpen(false)
          if (!uncertain) setTarget(null)
        }}
        onConfirm={() => void cancel()}
        busy={sending}
        message={cancelMessage}
        title="Cancel this scheduled trip?"
        description="This future listing will stop accepting matches. Your trip draft stays saved. An already activated live pool must be managed separately."
        confirmLabel={
          uncertain ? "Retry schedule cancellation" : "Cancel scheduled trip"
        }
        cancelLabel={uncertain ? "Close review" : "Keep scheduled trip"}
      />
    </section>
  )
}
