"use client"
import { riderLabel } from "../lib/rider-label"
import { createId } from "@/lib/id"
import { cn } from "@/lib/utils"
import { useRef, useState } from "react"
import type { MemberPool } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { localTimeCompact } from "../lib/time-zone"
import { Button, ConfirmDialog, Status } from "./ui"
import { Disclosure, Icon, Workspace, type WorkspaceItem } from "./workspace-ui"
import { JoinInbox } from "./join-inbox"
import { LiveRoom } from "./live-room"
import { BookingPanel } from "./booking-panel"
import { TravelControls } from "./travel-controls"
import { FarePanel } from "./fare-panel"
import { FareGate } from "./fare-gate"
import { SettlementPanel } from "./settlement-panel"
import { LeaveReplan } from "./leave-replan"
import { RideRouteMap } from "./ride-route-map"
import { ReportHelp } from "./report-help"
import { FeedbackPanel } from "./feedback-panel"

const ownLeg = (pool: MemberPool, riderId: string | undefined) =>
  pool.riders.find((rider) => rider.riderId === riderId) ?? pool.riders[0]

const shortRideId = (id: string) => id.slice(0, 8).toUpperCase()

const poolStatusLabels: Record<MemberPool["status"], string> = {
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

const poolStatusChips: Record<MemberPool["status"], string> = {
  OPEN: "Open",
  LOCKED: "Locked",
  BOOKING_IN_PROGRESS: "Booking",
  CAB_CONFIRMED: "Confirmed",
  IN_TRANSIT: "In transit",
  COMPLETED: "Done",
  SETTLED: "Settled",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
}

const formatKm = (meters: number) => `${(meters / 1000).toFixed(1)} km`

const formatMins = (seconds: number) => `${Math.max(1, Math.ceil(seconds / 60))} min`

const formatPickupWindow = (start: string, end: string, timeZone: string) => {
  const startLabel = localTimeCompact(start, timeZone)
  const endLabel = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(end))
  return `${startLabel} – ${endLabel}`
}

const seatWord = (count: number) => (count === 1 ? "seat" : "seats")

const luggageWord = (count: number) => (count === 1 ? "unit" : "units")

export function RideDashboard({
  pool,
  session,
  active,
  fresh,
  busy,
  now,
  zone,
  label,
  onChanged,
  onBack,
  onRefresh,
  onCancel,
  config,
}: {
  pool: MemberPool
  session: ReturnType<typeof useRiderSession>
  active: boolean
  fresh: boolean
  busy: boolean
  now: number
  zone: string
  label: string
  onChanged: () => Promise<void>
  onBack: () => void
  onRefresh: () => void
  onCancel: () => void
  config: MapConfig | null
}) {
  const { api, fail, state, profile } = session
  const title = useRef<HTMLHeadingElement>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveBusy, setLeaveBusy] = useState(false)
  const [leaveMessage, setLeaveMessage] = useState("")
  const [leaveReason, setLeaveReason] = useState("")
  const [section, setSection] = useState("overview")
  const ready = active && fresh
  const chatFocused = section === "chat"
  const current = pool.plan_state === "CURRENT"
  const inStatus = (...statuses: MemberPool["status"][]) =>
    statuses.includes(pool.status)
  const showRequests = inStatus("OPEN", "LOCKED")
  const hasChat = inStatus(
    "OPEN",
    "LOCKED",
    "BOOKING_IN_PROGRESS",
    "CAB_CONFIRMED",
    "IN_TRANSIT",
  )
  const soloHostOpen =
    pool.status === "OPEN" &&
    pool.riders.length === 1 &&
    pool.host_id === profile?.id
  const hasBooking =
    current &&
    (inStatus("LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED") ||
      soloHostOpen)
  const hasTravel =
    current && inStatus("CAB_CONFIRMED", "IN_TRANSIT", "COMPLETED")
  const hasFare =
    current &&
    inStatus("CAB_CONFIRMED", "IN_TRANSIT", "COMPLETED", "SETTLED")
  const hasSettlement = current && inStatus("COMPLETED", "SETTLED")
  const canCancelPool =
    soloHostOpen &&
    !pool.booker_id
  const canLeave =
    !pool.booker_id &&
    ["OPEN", "LOCKED"].includes(pool.status) &&
    pool.plan_state === "CURRENT" &&
    !canCancelPool
  const myRide = ownLeg(pool, profile?.id)
  const listingClosesAt = Math.min(
    Date.parse(pool.discovery_expires_at),
    Date.parse(pool.departure_end),
  )
  const listingClosed =
    pool.status === "OPEN" && now >= listingClosesAt
  const hasConfirmedCoRider = pool.riders.length > 1
  const needsMembershipHelp =
    pool.plan_state === "NEEDS_REPLAN" ||
    pool.plan_state === "AWAITING_CONSENT"
  const routeStops =
    pool.route?.stops ??
    ([
      {
        riderId: myRide.riderId,
        kind: "PICKUP" as const,
        point: myRide.pickup,
      },
      {
        riderId: myRide.riderId,
        kind: "DROP" as const,
        point: myRide.drop,
      },
    ] as const)
  const mapStops = routeStops.map((stop) => ({
    kind: stop.kind,
    point: stop.point,
    label: stop.point.label,
  }))
  const riderName = (riderId: string) => riderLabel(riderId, profile?.id, pool.riders)
  const seatsTaken = pool.riders.reduce((sum, rider) => sum + rider.seatsNeeded, 0)
  const luggageTaken = pool.riders.reduce(
    (sum, rider) => sum + rider.luggageUnits,
    0,
  )
  const travelDistanceM = pool.route?.distanceM ?? myRide.soloDistanceM
  const travelDurationS = pool.route?.durationS ?? myRide.soloDurationS
  const travelIsShared = Boolean(pool.route)
  const planMeta =
    pool.plan_state === "NEEDS_REPLAN"
      ? "Membership needs a replan"
      : pool.plan_state === "AWAITING_CONSENT"
        ? "Waiting for rider consent"
        : pool.status === "OPEN"
          ? "Open for co-riders"
          : "Locked plan for this ride"

  const handleLeave = async () => {
    if (!canLeave || leaveBusy || state !== "ready") return
    setLeaveBusy(true)
    setLeaveMessage("")
    try {
      await api.leavePool(
        pool.id,
        pool.version,
        leaveReason.trim(),
        createId(),
        AbortSignal.timeout(12000),
      )
      setLeaveOpen(false)
      setLeaveReason("")
      await onChanged()
      onBack()
    } catch (error) {
      fail(error)
      setLeaveMessage(errorText(error))
    } finally {
      setLeaveBusy(false)
    }
  }

  const bookingPanel = hasBooking ? (
    <BookingPanel
      poolId={pool.id}
      version={pool.version}
      session={session}
      active={ready}
      timeZone={zone}
      departureEnd={pool.departure_end}
      onChanged={onChanged}
    />
  ) : null

  const items: WorkspaceItem[] = [
    {
      id: "overview",
      label: "Overview",
      icon: "rides",
      content: (
        <div className="ride-overview-view">
          {showRequests ? (
            <JoinInbox
              key={pool.id}
              pool={pool}
              session={session}
              active={ready}
              timeZone={zone}
              onChanged={onChanged}
            />
          ) : null}

          <section
            className="overview-section overview-section--status"
            aria-labelledby="overview-trip-heading"
          >
            <header className="overview-section-head">
              <div className="overview-section-copy">
                <h3 id="overview-trip-heading">Your trip</h3>
                <p className="overview-section-meta">{planMeta}</p>
              </div>
              <span
                className="overview-status-badge"
                aria-label={poolStatusLabels[pool.status]}
              >
                {poolStatusChips[pool.status]}
              </span>
            </header>

            <div
              className="ride-pin-route ride-pin-route--compact"
              aria-label="Pickup and drop-off"
            >
              <div className="ride-pin-row">
                <span
                  className="ride-pin ride-pin--pickup"
                  aria-hidden="true"
                />
                <p className="ride-pin-text">
                  <span className="ride-pin-label">From</span>
                  <span className="ride-pin-value">{myRide.pickup.label}</span>
                </p>
              </div>
              <div className="ride-pin-row">
                <span className="ride-pin ride-pin--drop" aria-hidden="true" />
                <p className="ride-pin-text">
                  <span className="ride-pin-label">To</span>
                  <span className="ride-pin-value">{myRide.drop.label}</span>
                </p>
              </div>
            </div>

            <dl className="overview-facts overview-facts--plan">
              <div>
                <dt>Pickup window</dt>
                <dd>
                  {formatPickupWindow(
                    pool.departure_start,
                    pool.departure_end,
                    zone,
                  )}
                </dd>
              </div>
              <div>
                <dt>Your seats</dt>
                <dd>
                  {myRide.seatsNeeded} {seatWord(myRide.seatsNeeded)}
                </dd>
              </div>
              <div>
                <dt>Your luggage</dt>
                <dd>
                  {myRide.luggageUnits} {luggageWord(myRide.luggageUnits)}
                </dd>
              </div>
              <div>
                <dt>Pool capacity</dt>
                <dd>
                  {seatsTaken}/{pool.max_seats} seats · {luggageTaken}/
                  {pool.max_luggage_units} luggage
                </dd>
              </div>
              <div>
                <dt>{travelIsShared ? "Shared route" : "Your solo route"}</dt>
                <dd>
                  {formatKm(travelDistanceM)} · {formatMins(travelDurationS)}
                </dd>
              </div>
              {pool.status === "OPEN" ? (
                <div>
                  <dt>Listing closes</dt>
                  <dd>{localTimeCompact(pool.discovery_expires_at, zone)}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section
            className="overview-section"
            aria-labelledby="overview-riders-heading"
          >
            <header className="overview-section-head">
              <div className="overview-section-copy">
                <h3 id="overview-riders-heading">Riders</h3>
                <p className="overview-section-meta">
                  {pool.riders.length}{" "}
                  {pool.riders.length === 1 ? "rider" : "riders"} on this ride
                </p>
              </div>
            </header>
            <ul className="overview-rider-list">
              {pool.riders.map((rider) => {
                const isYou = rider.riderId === profile?.id
                const isHost = rider.riderId === pool.host_id
                const isBooker = rider.riderId === pool.booker_id
                return (
                  <li key={rider.riderId} className="overview-rider-card">
                    <div className="overview-rider-copy">
                      <strong>{isYou ? "You" : riderName(rider.riderId)}</strong>
                      <span>
                        {rider.seatsNeeded} {seatWord(rider.seatsNeeded)} ·{" "}
                        {rider.luggageUnits}{" "}
                        {luggageWord(rider.luggageUnits)} luggage
                      </span>
                    </div>
                    <div className="overview-rider-tags">
                      {isHost ? (
                        <span className="overview-chip overview-chip--accent">
                          Host
                        </span>
                      ) : null}
                      {isBooker ? (
                        <span className="overview-chip">Lead</span>
                      ) : null}
                      {isYou && !isHost ? (
                        <span className="overview-chip">You</span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          {bookingPanel}

          {pool.riders.length > 1 ? (
            <Disclosure title="Safety and feedback">
              <ReportHelp pool={pool} session={session} active={ready} />
              <FeedbackPanel pool={pool} session={session} active={ready} />
            </Disclosure>
          ) : null}

          {needsMembershipHelp ? (
            <LeaveReplan
              pool={pool}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}

          {canCancelPool ? (
            <div className="overview-leave">
              <Button
                type="button"
                intent="danger"
                emphasis="ghost"
                className="overview-leave-btn"
                disabled={!fresh || busy || state !== "ready"}
                onClick={onCancel}
              >
                Cancel live pool
              </Button>
            </div>
          ) : null}

          {canLeave ? (
            <div className="overview-leave">
              <Button
                type="button"
                intent="danger"
                emphasis="ghost"
                className="overview-leave-btn"
                disabled={!fresh || busy || state !== "ready"}
                onClick={() => {
                  setLeaveMessage("")
                  setLeaveOpen(true)
                }}
              >
                Leave pool
              </Button>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: "route",
      label: "Route",
      icon: "route",
      content: (
        <div className="ride-route-view">
          <div className="ride-route-map-wrap">
            {section === "route" && <RideRouteMap
              key={`${pool.id}:${pool.route_version}:${routeStops.length}`}
              config={config}
              stops={mapStops}
              {...(pool.route?.geometry
                ? { geometry: pool.route.geometry }
                : {})}
            />}
          </div>

          <section
            className="ride-route-stops"
            aria-labelledby="ride-stop-order-heading"
          >
            <header className="ride-route-stops-head">
              <h3 id="ride-stop-order-heading">Stop order</h3>
              {pool.route ? (
                <p className="ride-route-stops-meta">
                  {(pool.route.distanceM / 1000).toFixed(1)} km ·{" "}
                  {Math.ceil(pool.route.durationS / 60)} min
                </p>
              ) : (
                <p className="ride-route-stops-meta">
                  {hasConfirmedCoRider
                    ? current
                      ? "Waiting for shared route"
                      : "Membership needs attention"
                    : "Your stops"}
                </p>
              )}
            </header>
            <ol className="ride-route-timeline">
              {routeStops.map((stop, i) => (
                <li key={`${stop.riderId}:${stop.kind}:${i}`}>
                  <span
                    className={cn(
                      "ride-route-stop-mark",
                      stop.kind === "PICKUP"
                        ? "ride-route-stop-mark--pickup"
                        : "ride-route-stop-mark--drop",
                    )}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <div className="ride-route-stop-copy">
                    <p className="ride-route-stop-kind">
                      {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"}
                      <span aria-hidden="true"> · </span>
                      {riderName(stop.riderId)}
                    </p>
                    <p className="ride-route-stop-place">{stop.point.label}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {hasTravel ? (
            <TravelControls
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready && section === "route"}
              onChanged={onChanged}
            />
          ) : null}
        </div>
      ),
    },
    ...(hasChat
      ? [
          {
            id: "chat",
            label: "Chat",
            icon: "chat" as const,
            content: (
              <LiveRoom
                key={pool.id}
                pool={pool}
                session={session}
                active={active}
                config={config}
              />
            ),
          },
        ]
      : []),
    {
      id: "money",
      label: "Fare",
      icon: "wallet",
      content: (
        <div className="ride-fare-view">
          {hasFare ? (
            <FarePanel
              poolId={pool.id}
              version={pool.version}
              routeVersion={pool.route_version}
              riders={pool.riders}
              bookerId={pool.booker_id}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : (
            <FareGate
              pool={pool}
              actorId={profile?.id}
              onOpenOverview={() => setSection("overview")}
            />
          )}
          {hasSettlement ? (
            <SettlementPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}
        </div>
      ),
    },
  ]

  return (
    <section
      aria-label="Current ride"
      className={cn("ride-detail", chatFocused && "ride-detail--chat")}
    >
      <div className="ride-detail-scroll">
        <div
          className={cn(
            "ride-detail-top",
            chatFocused && "ride-detail-top--compact",
          )}
        >
          <header className="ride-detail-toolbar">
            <Button
              type="button"
              emphasis="ghost"
              className="ride-detail-icon-btn"
              onClick={onBack}
              aria-label="Back to rides"
            >
              <Icon name="arrowLeft" />
            </Button>
            <div className="ride-detail-toolbar-copy">
              <h2
                ref={title}
                tabIndex={-1}
                className="ride-detail-status"
              >
                {label}
              </h2>
              <p className="ride-detail-meta">
                <span className="ride-detail-id" title={pool.id}>
                  {shortRideId(pool.id)}
                </span>
                <span aria-hidden="true" className="ride-detail-meta-sep">
                  ·
                </span>
                <time dateTime={pool.departure_start}>
                  {localTimeCompact(pool.departure_start, zone)}
                </time>
              </p>
            </div>
            <Button
              type="button"
              emphasis="ghost"
              className="ride-detail-icon-btn"
              busy={busy}
              disabled={state !== "ready"}
              onClick={onRefresh}
              aria-label={busy ? "Refreshing ride" : "Refresh ride"}
            >
              <Icon name="refresh" />
            </Button>
          </header>

          {!chatFocused ? (
            <>
              {listingClosed ? (
                <Status>
                  Listing closed to new riders. Pull refresh for the latest
                  status.
                </Status>
              ) : null}

              {!current ? (
                <Status error>
                  {pool.plan_state === "NEEDS_REPLAN"
                    ? "Route needs replanning after a membership change."
                    : "Proposed route needs member consent."}{" "}
                  Do not travel on the earlier route.
                </Status>
              ) : null}
            </>
          ) : null}
        </div>

        <Workspace
          items={items}
          label="Ride sections"
          selectedId={section}
          onSelect={setSection}
        />
      </div>

      <ConfirmDialog
        open={leaveOpen}
        onClose={() => {
          if (!leaveBusy) setLeaveOpen(false)
        }}
        onConfirm={() => void handleLeave()}
        busy={leaveBusy}
        message={leaveMessage}
        title="Leave this pool?"
        description="You will leave this live ride. You can plan a new ride afterwards."
        confirmLabel="Leave pool"
        cancelLabel="Stay in pool"
        confirmDisabled={!canLeave}
      >
        <label className="ride-leave-reason">
          Optional reason
          <input
            value={leaveReason}
            maxLength={300}
            onChange={(event) => setLeaveReason(event.target.value)}
          />
        </label>
      </ConfirmDialog>
    </section>
  )
}
