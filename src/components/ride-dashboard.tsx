"use client"
import { createId } from "@/lib/id"
import { cn } from "@/lib/utils"
import { useRef, useState } from "react"
import type { MemberPool } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { localTimeCompact } from "../lib/time-zone"
import { Button, ConfirmDialog, Status } from "./ui"
import {
  EmptyState,
  Icon,
  Workspace,
  type WorkspaceItem,
} from "./workspace-ui"
import { JoinInbox } from "./join-inbox"
import { LiveRoom } from "./live-room"
import { BookingPanel } from "./booking-panel"
import { TravelControls } from "./travel-controls"
import { FarePanel } from "./fare-panel"
import { FareGate } from "./fare-gate"
import { SettlementPanel } from "./settlement-panel"
import { LeaveReplan } from "./leave-replan"
import { RideRouteMap } from "./ride-route-map"

const ownLeg = (pool: MemberPool, riderId: string | undefined) =>
  pool.riders.find((rider) => rider.riderId === riderId) ?? pool.riders[0]

const shortRideId = (id: string) => id.slice(0, 8).toUpperCase()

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
  config: MapConfig | null
}) {
  const { api, fail, state, profile } = session
  const title = useRef<HTMLHeadingElement>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [leaveBusy, setLeaveBusy] = useState(false)
  const [leaveMessage, setLeaveMessage] = useState("")
  const [leaveReason, setLeaveReason] = useState("")
  const [section, setSection] = useState("requests")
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
  /** Claim / cab confirm is the Route primary task — keep it above the stop list. */
  const bookingNeedsAction =
    hasBooking &&
    (soloHostOpen || inStatus("LOCKED", "BOOKING_IN_PROGRESS"))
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
  const riderName = (riderId: string) =>
    riderId === profile?.id
      ? "You"
      : `Co-rider ${pool.riders.findIndex((r) => r.riderId === riderId) + 1}`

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

  const items: WorkspaceItem[] = [
    {
      id: "requests",
      label: "Requests",
      icon: "person",
      content: showRequests ? (
        <JoinInbox
          key={pool.id}
          pool={pool}
          session={session}
          active={ready}
          timeZone={zone}
          onChanged={onChanged}
        />
      ) : (
        <EmptyState icon="person" title="Requests closed">
          This ride is no longer open to new co-riders. Use Route, Chat, and Fare
          with your current group.
        </EmptyState>
      ),
    },
    {
      id: "overview",
      label: "Route",
      icon: "route",
      content: (
        <div className="ride-route-view">
          <div className="ride-route-map-wrap">
            <RideRouteMap
              key={`${pool.id}:${pool.route_version}:${routeStops.length}`}
              config={config}
              stops={mapStops}
              {...(pool.route?.geometry
                ? { geometry: pool.route.geometry }
                : {})}
            />
          </div>

          {bookingNeedsAction ? (
            <BookingPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              timeZone={zone}
              departureEnd={pool.departure_end}
              onChanged={onChanged}
            />
          ) : null}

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

          {needsMembershipHelp ? (
            <LeaveReplan
              pool={pool}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}

          {hasBooking && !bookingNeedsAction ? (
            <BookingPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              timeZone={zone}
              departureEnd={pool.departure_end}
              onChanged={onChanged}
            />
          ) : null}
          {hasTravel ? (
            <TravelControls
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}

          {canLeave ? (
            <div className="ride-route-leave">
              <Button
                type="button"
                intent="danger"
                emphasis="ghost"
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
              onOpenRoute={() => setSection("overview")}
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
        description="You will leave this live ride. Your trip draft stays saved so you can plan again."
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
