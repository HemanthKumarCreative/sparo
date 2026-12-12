"use client"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
import type { MemberPool, OwnJoinRequest } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { ApiError, errorText } from "../lib/api"
import { deviceTimeZone, localTimeCompact } from "../lib/time-zone"
import { Button, ConfirmDialog, Status } from "./ui"
import { ScheduledListings } from "./scheduled-listings"
import { RideDashboard } from "./ride-dashboard"
import { EmptyState, Icon } from "./workspace-ui"
import { cn } from "@/lib/utils"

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

const isArchivedRide = (pool: MemberPool, now: number) => {
  if (
    pool.status === "COMPLETED" ||
    pool.status === "SETTLED" ||
    pool.status === "CANCELLED" ||
    pool.status === "EXPIRED"
  )
    return true
  // Keep underway rides in Active even after the pickup clock passes.
  if (
    pool.status === "BOOKING_IN_PROGRESS" ||
    pool.status === "CAB_CONFIRMED" ||
    pool.status === "IN_TRANSIT"
  )
    return false
  return now >= Date.parse(pool.departure_start)
}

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
}: {
  session: ReturnType<typeof useRiderSession>
  active: boolean
  config: MapConfig | null
  focusRideId?: string | null
  onFocusRideConsumed?: () => void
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
        return selectable.some((item) => item.id === prev) ? prev : null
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
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, 10000)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const resume = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now())
        void refresh()
      }
    }
    document.addEventListener("visibilitychange", resume)
    return () => {
      clearInterval(timer)
      clearInterval(tick)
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
      const unknown =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status >= 500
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

  const fresh =
    !!checkedAt && now - Date.parse(checkedAt) < 30000 && state === "ready"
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
  const selectedPool =
    activePools.find((item) => item.id === selectedRideId) ?? null
  const showingDetail = !!selectedPool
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
    const body = (
      <>
        <div className="ride-card-top">
          <span className="ride-card-status">{poolLabels[pool.status]}</span>
          {interactive ? (
            <Icon name="arrow" className="ride-card-chevron" />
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
          <span>
            {interactive ? "Leaves" : "Pickup"}{" "}
            {localTimeCompact(pool.departure_start, zone)}
          </span>
          <span>
            {pool.riders.length}{" "}
            {pool.riders.length === 1 ? "rider" : "riders"}
          </span>
          {pool.route ? (
            <span>{(pool.route.distanceM / 1000).toFixed(1)} km</span>
          ) : null}
        </div>
      </>
    )
    if (!interactive) {
      return (
        <div
          className={cn(
            "ride-card",
            "ride-card--static",
            `ride-card--${poolTone(pool.status)}`,
          )}
        >
          {body}
        </div>
      )
    }
    return (
      <button
        type="button"
        className={cn("ride-card", `ride-card--${poolTone(pool.status)}`)}
        onClick={() => setSelectedRideId(pool.id)}
        aria-label={`Open ride: ${poolLabels[pool.status]}`}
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
        <h1 ref={title} tabIndex={-1} className="sr-only">
          My rides
        </h1>
      ) : null}

      <div className="my-rides-scroll">
        {message ? <Status error>{message}</Status> : null}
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
        {checkedAt && !fresh ? (
          <Status error>
            This view is out of date. Refresh before changing your ride.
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
            />
          </div>
        ) : checkedAt ? (
          <div className="my-rides-stack">
            <section className="my-rides-section" aria-label="Active rides">
              <div className="my-rides-section-head">
                <h2 className="my-rides-section-title">
                  Active rides
                  {activePools.length ? (
                    <span className="my-rides-count">{activePools.length}</span>
                  ) : null}
                </h2>
                <Button
                  type="button"
                  emphasis="ghost"
                  className="ride-detail-icon-btn"
                  busy={busy}
                  disabled={state !== "ready" || cancelBusy}
                  onClick={() => void refresh()}
                  aria-label="Refresh rides"
                >
                  <Icon name="refresh" />
                </Button>
              </div>
              {activePools.length ? (
                <ul className="ride-card-list">
                  {activePools.map((pool) => (
                    <li key={pool.id}>{renderRideCard(pool, true)}</li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No active rides">
                  Choose your route to find co-riders for your next trip.
                </EmptyState>
              )}
            </section>

            <section className="my-rides-section" aria-label="Archived rides">
              <h2 className="my-rides-section-title">
                Archived rides
                {archivedPools.length ? (
                  <span className="my-rides-count">{archivedPools.length}</span>
                ) : null}
              </h2>
              {archivedPools.length ? (
                <ul className="ride-card-list">
                  {archivedPools.map((pool) => (
                    <li key={pool.id}>{renderRideCard(pool, false)}</li>
                  ))}
                </ul>
              ) : (
                <p className="field-help my-rides-archive-empty">
                  Rides move here after their pickup time has passed.
                </p>
              )}
            </section>

            {orderedRequests.length > 0 ? (
              <section className="my-rides-section" aria-label="Join requests">
                <h2 className="my-rides-section-title">
                  Join requests
                  <span className="my-rides-count">
                    {orderedRequests.length}
                  </span>
                </h2>
                {truncated ? (
                  <p className="field-help">
                    Showing your 50 most recent requests.
                  </p>
                ) : null}
                <ul className="ride-card-list">
                  {orderedRequests.map((item) => {
                    const status =
                      item.status === "PENDING" &&
                      now >= Date.parse(item.expiresAt)
                        ? "EXPIRED"
                        : item.status
                    return (
                      <li
                        key={item.requestId}
                        className={cn(
                          "ride-card",
                          "ride-card--static",
                          `ride-card--${requestTone(status)}`,
                        )}
                      >
                        <div className="ride-card-top">
                          <span className="ride-card-status">
                            {requestLabels[status]}
                          </span>
                        </div>
                        <div className="ride-card-facts">
                          {item.preview ? (
                            <span>
                              {(item.preview.rider.distanceM / 1000).toFixed(1)}{" "}
                              km · about{" "}
                              {Math.ceil(item.preview.rider.durationS / 60)} min
                            </span>
                          ) : (
                            <span>Route preview unavailable</span>
                          )}
                          {status === "PENDING" ? (
                            <span>
                              Expires {localTimeCompact(item.expiresAt, zone)}
                            </span>
                          ) : status === "ACCEPTED" &&
                            pools.some((ride) => ride.id === item.poolId) ? (
                            <span>Listed in your active rides above</span>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ) : null}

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
        description="Your listing will stop accepting requests. Your trip draft stays saved so you can search again."
        confirmLabel={uncertain ? "Retry cancellation" : "Cancel live pool"}
        cancelLabel={uncertain ? "Check current status" : "Keep live pool"}
      />
    </div>
  )
}
