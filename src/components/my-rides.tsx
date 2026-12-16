"use client"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
import type { MemberPool, OwnJoinRequest } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText, isUncertainMutation } from "../lib/api"
import { deviceTimeZone, localTimeCompact } from "../lib/time-zone"
import { Button, ConfirmDialog, Status } from "./ui"
import { ScheduledListings } from "./scheduled-listings"
import { RideDashboard } from "./ride-dashboard"
import { EmptyState, Icon } from "./workspace-ui"
import { activityRealtime } from "../lib/activity-realtime"
import { cn } from "@/lib/utils"

const ARCHIVED_PREVIEW_COUNT = 3

const poolLabels: Record<MemberPool["status"], string> = {
  OPEN: "Waiting for co-riders",
  LOCKED: "Co-riders confirmed",
  BOOKING_IN_PROGRESS: "Cab booking in progress",
  CAB_CONFIRMED: "Cab confirmed",
  IN_TRANSIT: "On the way",
  COMPLETED: "Completed",
  SETTLED: "Settled",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
}

const requestLabels: Record<OwnJoinRequest["status"], string> = {
  PENDING: "Waiting for host",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  EXPIRED: "Expired",
  SUPERSEDED: "Replaced",
}

const poolTone = (status: MemberPool["status"]) => {
  if (status === "CANCELLED" || status === "EXPIRED") return "muted"
  if (status === "COMPLETED" || status === "SETTLED") return "done"
  return "live"
}

/** Pickup start + shared route duration, else longest solo leg. */
const approximateDropAtMs = (pool: MemberPool) => {
  const pickupMs = Date.parse(pool.departure_start)
  const durationS =
    pool.route?.durationS ??
    Math.max(0, ...pool.riders.map((rider) => rider.soloDurationS))
  return pickupMs + durationS * 1000
}

const isArchivedRide = (pool: MemberPool, now: number) => {
  if (
    pool.status === "COMPLETED" ||
    pool.status === "SETTLED" ||
    pool.status === "CANCELLED" ||
    pool.status === "EXPIRED"
  )
    return true
  // Keep underway rides in Active even after the estimated drop clock passes.
  if (
    pool.status === "BOOKING_IN_PROGRESS" ||
    pool.status === "CAB_CONFIRMED" ||
    pool.status === "IN_TRANSIT"
  )
    return false
  return now >= approximateDropAtMs(pool)
}

const isTerminalRide = (pool: MemberPool) =>
  ["COMPLETED", "SETTLED", "CANCELLED", "EXPIRED"].includes(pool.status)

const requestTone = (status: OwnJoinRequest["status"]) => {
  if (status === "PENDING") return "live"
  if (status === "ACCEPTED") return "done"
  return "muted"
}

const ownLeg = (pool: MemberPool, riderId: string | undefined) =>
  pool.riders.find((rider) => rider.riderId === riderId) ?? pool.riders[0]

const poolListEqual = (a: MemberPool[], b: MemberPool[]) =>
  a.length === b.length &&
  a.every(
    (item, index) =>
      item.id === b[index]?.id &&
      item.version === b[index]?.version &&
      item.status === b[index]?.status,
  )

const requestListEqual = (a: OwnJoinRequest[], b: OwnJoinRequest[]) =>
  a.length === b.length &&
  a.every(
    (item, index) =>
      item.requestId === b[index]?.requestId &&
      item.status === b[index]?.status &&
      item.poolId === b[index]?.poolId,
  )

export function MyRides({
  session,
  active,
  config,
  focusRideId = null,
  onFocusRideConsumed,
  onPlanRide,
  onDetailOpenChange,
}: {
  session: ReturnType<typeof useRiderSession>
  active: boolean
  config: MapConfig | null
  focusRideId?: string | null
  onFocusRideConsumed?: () => void
  onPlanRide?: () => void
  onDetailOpenChange?: (open: boolean) => void
}) {
  const { api, publish, fail, state } = session
  const [pools, setPools] = useState<MemberPool[]>([]),
    [requests, setRequests] = useState<OwnJoinRequest[]>([]),
    [truncated, setTruncated] = useState(false),
    [checkedAt, setCheckedAt] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [cancelOpen, setCancelOpen] = useState(false),
    [cancelBusy, setCancelBusy] = useState(false),
    [cancelMessage, setCancelMessage] = useState(""),
    [uncertain, setUncertain] = useState(false),
    [selectedRideId, setSelectedRideId] = useState<string | null>(null),
    [showAllArchived, setShowAllArchived] = useState(false),
    [zone] = useState(deviceTimeZone),
    [now, setNow] = useState(Date.now)
  const title = useRef<HTMLHeadingElement>(null),
    read = useRef<AbortController | null>(null),
    write = useRef<AbortController | null>(null),
    mounted = useRef(true),
    focusRide = useRef(focusRideId),
    consumeFocus = useRef(onFocusRideConsumed),
    cancellation = useRef<{ id: string; version: number; key: string } | null>(
      null,
    )
  focusRide.current = focusRideId
  consumeFocus.current = onFocusRideConsumed
  const poolIds = pools.map((item) => item.id).join("|")

  const refresh = useCallback(async () => {
    if (read.current || write.current || !active || state !== "ready") return
    const controller = new AbortController()
    read.current = controller
    setBusy(true)
    setMessage("")
    try {
      const [profile, history, activePools] = await Promise.all([
        api.me(controller.signal),
        api.ownJoinRequests(controller.signal),
        api.myPools(controller.signal),
      ])
      if (controller.signal.aborted || !mounted.current) return
      publish(profile)
      setPools((prior) =>
        poolListEqual(prior, activePools.pools) ? prior : activePools.pools,
      )
      setRequests((prior) =>
        requestListEqual(prior, history.requests) ? prior : history.requests,
      )
      setTruncated(history.truncated)
      setCheckedAt(new Date().toISOString())
      setNow(Date.now())
      const focused = focusRide.current
      const selectable = activePools.pools.filter(
        (item) => !isArchivedRide(item, Date.now()),
      )
      const hasFocused =
        !!focused && selectable.some((item) => item.id === focused)
      setSelectedRideId((prev) => {
        if (hasFocused) return focused
        if (!prev) return null
        return activePools.pools.some((item) => item.id === prev && (!isArchivedRide(item, Date.now()) || isTerminalRide(item))) ? prev : null
      })
      if (
        cancellation.current &&
        !selectable.some((item) => item.id === cancellation.current?.id)
      ) {
        cancellation.current = null
        setUncertain(false)
        setCancelOpen(false)
      }
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return
      fail(error)
      setPools([])
      setRequests([])
      setCheckedAt("")
      setMessage(errorText(error))
    } finally {
      if (read.current === controller) {
        read.current = null
        if (mounted.current) setBusy(false)
      }
    }
  }, [active, state, api, publish, fail])

  useEffect(() => {
    if (active) title.current?.focus()
    else setShowAllArchived(false)
  }, [active])

  useEffect(() => {
    if (!active || !focusRideId || !poolIds) return
    const focused = pools.find((item) => item.id === focusRideId)
    if (!focused || isArchivedRide(focused, Date.now())) return
    setSelectedRideId((prev) => (prev === focusRideId ? prev : focusRideId))
    consumeFocus.current?.()
  }, [active, focusRideId, poolIds, pools])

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
      setCheckedAt("")
      return
    }
    void refresh()
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const resume = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now())
        void refresh()
      }
    }
    const unsub = activityRealtime.subscribe((event) => {
      if (
        event.scopes.includes("rides") ||
        event.scopes.includes("inbox")
      )
        void refresh()
    })
    document.addEventListener("visibilitychange", resume)
    return () => {
      clearInterval(tick)
      unsub()
      document.removeEventListener("visibilitychange", resume)
      read.current?.abort()
      read.current = null
    }
  }, [active, state, refresh])

  async function cancel() {
    const target =
      pools.find((item) => item.id === selectedRideId) ??
      pools.find((item) => item.id === cancellation.current?.id) ??
      null
    if (write.current || state !== "ready" || (!target && !cancellation.current))
      return
    cancellation.current ??= {
      id: target!.id,
      version: target!.version,
      key: createId(),
    }
    const command = cancellation.current,
      controller = new AbortController()
    write.current = controller
    read.current?.abort()
    read.current = null
    setBusy(false)
    setCancelBusy(true)
    setCancelMessage("")
    try {
      await api.cancelPool(
        command.id,
        command.version,
        command.key,
        controller.signal,
      )
      if (!mounted.current || controller.signal.aborted) return
      cancellation.current = null
      setUncertain(false)
      setCancelOpen(false)
      setSelectedRideId(null)
      write.current = null
      setCancelBusy(false)
      await refresh()
    } catch (error) {
      if (!mounted.current || controller.signal.aborted) return
      fail(error)
      const unknown = isUncertainMutation(error, uncertain)
      setUncertain(unknown)
      if (!unknown) {
        cancellation.current = null
        setCancelOpen(false)
        write.current = null
        setCancelBusy(false)
        await refresh()
        setMessage(errorText(error))
      } else
        setCancelMessage(
          "Cancellation could not be confirmed. Retry to check the same cancellation; no second command will be created.",
        )
    } finally {
      if (write.current === controller) {
        write.current = null
        if (mounted.current) setCancelBusy(false)
      }
    }
  }

  const fresh = !!checkedAt && state === "ready"
  const activePools = pools
    .filter((item) => !isArchivedRide(item, now))
    .sort(
      (a, b) =>
        Date.parse(a.departure_start) - Date.parse(b.departure_start) ||
        a.id.localeCompare(b.id),
    )
  const archivedPools = pools
    .filter((item) => isArchivedRide(item, now))
    .sort(
      (a, b) =>
        Date.parse(b.departure_start) - Date.parse(a.departure_start) ||
        b.id.localeCompare(a.id),
    )
  const archivedHasMore = archivedPools.length > ARCHIVED_PREVIEW_COUNT
  const visibleArchivedPools =
    showAllArchived || !archivedHasMore
      ? archivedPools
      : archivedPools.slice(0, ARCHIVED_PREVIEW_COUNT)
  const selectedPool =
    pools.find((item) => item.id === selectedRideId && (!isArchivedRide(item, now) || isTerminalRide(item))) ?? null
  const showingDetail = !!selectedPool
  useEffect(() => {
    onDetailOpenChange?.(active && showingDetail)
    return () => onDetailOpenChange?.(false)
  }, [active, showingDetail, onDetailOpenChange])
  const pendingRequests = requests.filter((item) => {
    const expired =
      item.status === "PENDING" && now >= Date.parse(item.expiresAt)
    return item.status === "PENDING" && !expired
  })
  const otherRequests = requests.filter((item) => {
    const expired =
      item.status === "PENDING" && now >= Date.parse(item.expiresAt)
    return !(item.status === "PENDING" && !expired)
  })
  const orderedRequests = [...pendingRequests, ...otherRequests]

  const renderRideCard = (pool: MemberPool, interactive: boolean) => {
    const leg = ownLeg(pool, session.profile?.id)
    const statusLabel = poolLabels[pool.status]
    const leaveLabel = localTimeCompact(pool.departure_start, zone)
    const whenKind = interactive && !isTerminalRide(pool) ? "Leaves" : "Pickup"
    const riderCount = pool.riders.length
    const riderLabel = riderCount === 1 ? "rider" : "riders"
    const body = (
      <>
        <div className="ride-card-top">
          <span className="ride-card-status">{statusLabel}</span>
          {interactive ? (
            <span className="ride-card-affordance" aria-hidden="true">
              <Icon name="arrow" className="ride-card-chevron" />
            </span>
          ) : null}
        </div>
        <div className="ride-pin-route ride-pin-route--compact">
          <div className="ride-pin-row">
            <span className="ride-pin ride-pin--pickup" aria-hidden="true" />
            <p className="ride-pin-text">
              <span className="ride-pin-label">From</span>
              <span className="ride-pin-value">{leg.pickup.label}</span>
            </p>
          </div>
          <div className="ride-pin-row">
            <span className="ride-pin ride-pin--drop" aria-hidden="true" />
            <p className="ride-pin-text">
              <span className="ride-pin-label">To</span>
              <span className="ride-pin-value">{leg.drop.label}</span>
            </p>
          </div>
        </div>
        <div className="ride-card-facts">
          <span className="ride-card-fact ride-card-fact--when">
            <span className="ride-card-fact-label">{whenKind}</span>{" "}
            <time dateTime={pool.departure_start}>{leaveLabel}</time>
          </span>
          <span aria-hidden="true" className="ride-card-fact-sep">
            ·
          </span>
          <span className="ride-card-fact">
            {riderCount} {riderLabel}
          </span>
        </div>
      </>
    )
    if (!interactive) {
      return (
        <article
          className={cn(
            "ride-card",
            "ride-card--static",
            `ride-card--${poolTone(pool.status)}`,
          )}
          aria-label={`${statusLabel}. From ${leg.pickup.label} to ${leg.drop.label}. Pickup ${leaveLabel}. ${riderCount} ${riderLabel}.`}
        >
          {body}
        </article>
      )
    }
    return (
      <button
        type="button"
        className={cn("ride-card", `ride-card--${poolTone(pool.status)}`)}
        onClick={() => setSelectedRideId(pool.id)}
        aria-label={`Open ride: ${statusLabel}. From ${leg.pickup.label} to ${leg.drop.label}. ${whenKind} ${leaveLabel}. ${riderCount} ${riderLabel}.`}
      >
        {body}
      </button>
    )
  }

  return (
    <div
      className={cn(
        "my-rides",
        active && showingDetail && "my-rides--detail",
        active && !showingDetail && "my-rides--list",
      )}
    >
      {!showingDetail ? (
        <h1 ref={title} tabIndex={-1} className="rider-page-title">
          My rides
        </h1>
      ) : null}

      <div className="my-rides-scroll">
        {message ? <Status error>{message}</Status> : null}
        {!checkedAt && message && !busy && <Button type="button" emphasis="outline" onClick={() => void refresh()}>Retry loading rides</Button>}
        {uncertain ? (
          <Status error>
            Cancellation has not been confirmed.{" "}
            <Button
              type="button"
              emphasis="outline"
              onClick={() => setCancelOpen(true)}
            >
              Resolve cancellation
            </Button>
          </Status>
        ) : null}
        {showingDetail && selectedPool ? (
          <div className="my-rides-detail">
            <RideDashboard
              key={selectedPool.id}
              pool={selectedPool}
              session={session}
              active={active}
              fresh={fresh}
              busy={busy}
              now={now}
              zone={zone}
              label={poolLabels[selectedPool.status]}
              onChanged={refresh}
              config={config}
              onBack={() => setSelectedRideId(null)}
              onRefresh={() => void refresh()}
              onCancel={() => { setCancelMessage(""); setCancelOpen(true) }}
            />
          </div>
        ) : checkedAt ? (
          <div className="my-rides-stack">
            {orderedRequests.length > 0 ? (
              <section
                className="my-rides-section"
                aria-labelledby="join-requests-heading"
              >
                <div className="my-rides-section-head">
                  <h2
                    id="join-requests-heading"
                    className="my-rides-section-title"
                  >
                    Join requests
                    <span className="my-rides-count">
                      {orderedRequests.length}
                      <span className="sr-only">
                        {orderedRequests.length === 1
                          ? " join request"
                          : " join requests"}
                      </span>
                    </span>
                  </h2>
                </div>
                {truncated ? (
                  <p className="field-help">
                    Showing your 50 most recent requests.
                  </p>
                ) : null}
                <ul className="ride-card-list" role="list">
                  {orderedRequests.map((item) => {
                    const status =
                      item.status === "PENDING" &&
                      now >= Date.parse(item.expiresAt)
                        ? "EXPIRED"
                        : item.status
                    return (
                      <li key={item.requestId} role="listitem">
                        <article
                          className={cn(
                            "ride-card",
                            "ride-card--static",
                            `ride-card--${requestTone(status)}`,
                          )}
                          aria-label={`${requestLabels[status]} join request`}
                        >
                          <div className="ride-card-top">
                            <span className="ride-card-status">
                              {requestLabels[status]}
                            </span>
                          </div>
                          <div className="ride-card-facts">
                            {item.preview ? (
                              <span className="ride-card-fact">
                                About{" "}
                                {Math.ceil(item.preview.rider.durationS / 60)}{" "}
                                min away
                              </span>
                            ) : (
                              <span className="ride-card-fact">
                                Route preview unavailable
                              </span>
                            )}
                            {status === "PENDING" ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="ride-card-fact-sep"
                                >
                                  ·
                                </span>
                                <span className="ride-card-fact ride-card-fact--when">
                                  <span className="ride-card-fact-label">
                                    Expires
                                  </span>{" "}
                                  <time dateTime={item.expiresAt}>
                                    {localTimeCompact(item.expiresAt, zone)}
                                  </time>
                                </span>
                              </>
                            ) : status === "ACCEPTED" &&
                              pools.some((ride) => ride.id === item.poolId) ? (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="ride-card-fact-sep"
                                >
                                  ·
                                </span>
                                <span className="ride-card-fact">
                                  Listed in your active rides below
                                </span>
                              </>
                            ) : null}
                          </div>
                        </article>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null}

            <section className="my-rides-section" aria-labelledby="active-rides-heading">
              <div className="my-rides-section-head">
                <h2
                  id="active-rides-heading"
                  className="my-rides-section-title"
                >
                  Active rides
                  {activePools.length ? (
                    <span className="my-rides-count">
                      {activePools.length}
                      <span className="sr-only">
                        {activePools.length === 1
                          ? " active ride"
                          : " active rides"}
                      </span>
                    </span>
                  ) : null}
                </h2>
                <Button
                  type="button"
                  emphasis="ghost"
                  className="ride-detail-icon-btn"
                  busy={busy}
                  disabled={state !== "ready" || cancelBusy}
                  onClick={() => void refresh()}
                  aria-label={busy ? "Refreshing rides" : "Refresh rides"}
                >
                  <Icon name="refresh" />
                </Button>
              </div>
              {activePools.length ? (
                <ul className="ride-card-list" role="list">
                  {activePools.map((pool) => (
                    <li key={pool.id} role="listitem">
                      {renderRideCard(pool, true)}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  className="my-rides-empty"
                  icon="route"
                  title="No active rides yet"
                  action={
                    onPlanRide ? (
                      <Button
                        type="button"
                        className="my-rides-empty-cta"
                        onClick={onPlanRide}
                      >
                        Plan a ride
                      </Button>
                    ) : undefined
                  }
                >
                  Rides you plan or join show up here while they are still open.
                </EmptyState>
              )}
            </section>

            <section
              className="my-rides-section"
              aria-labelledby="archived-rides-heading"
            >
              <div className="my-rides-section-head">
                <h2
                  id="archived-rides-heading"
                  className="my-rides-section-title"
                >
                  Archived rides
                  {archivedPools.length ? (
                    <span className="my-rides-count">
                      {archivedPools.length}
                      <span className="sr-only">
                        {archivedPools.length === 1
                          ? " archived ride"
                          : " archived rides"}
                      </span>
                    </span>
                  ) : null}
                </h2>
                {archivedHasMore ? (
                  <Button
                    type="button"
                    emphasis="ghost"
                    className="my-rides-view-all"
                    onClick={() => setShowAllArchived((open) => !open)}
                    aria-expanded={showAllArchived}
                    aria-controls="archived-rides-list"
                  >
                    {showAllArchived ? "Show less" : "View all"}
                  </Button>
                ) : null}
              </div>
              {archivedPools.length ? (
                <ul
                  id="archived-rides-list"
                  className="ride-card-list"
                  role="list"
                >
                  {visibleArchivedPools.map((pool) => (
                    <li key={pool.id} role="listitem">
                      {renderRideCard(pool, isTerminalRide(pool))}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  className="my-rides-empty my-rides-empty--quiet"
                  icon="calendar"
                  title="No archived rides yet"
                >
                  Completed, cancelled, and expired rides appear here after
                  their estimated drop time.
                </EmptyState>
              )}
            </section>

            <ScheduledListings
              session={session}
              active={active}
              timeZone={zone}
            />
          </div>
        ) : (
          <p className="my-rides-loading" aria-live="polite">
            {busy ? "Checking your rides…" : null}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => {
          setCancelOpen(false)
          if (uncertain) void refresh()
        }}
        onConfirm={() => void cancel()}
        busy={cancelBusy}
        message={cancelMessage}
        title="Cancel your unmatched live pool?"
        description="Your listing will stop accepting requests. You can plan a new ride afterwards."
        confirmLabel={uncertain ? "Retry cancellation" : "Cancel live pool"}
        cancelLabel={uncertain ? "Check current status" : "Keep live pool"}
      />
    </div>
  )
}
