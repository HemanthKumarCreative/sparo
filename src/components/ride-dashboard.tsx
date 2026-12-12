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
  const hasBooking =
    current && inStatus("LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED")
  const hasTravel =
    current && inStatus("CAB_CONFIRMED", "IN_TRANSIT", "COMPLETED")
  const hasFare = current && inStatus("IN_TRANSIT", "COMPLETED", "SETTLED")
  const hasSettlement = current && inStatus("COMPLETED", "SETTLED")
  const canCancelPool =
    pool.status === "OPEN" &&
    pool.riders.length === 1 &&
    pool.host_id === profile?.id &&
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
  const listingClosed = now >= listingClosesAt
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
        <EmptyState icon="person" title="Not accepting requests">
          This ride is locked or no longer open to new co-riders. Switch to Route
          to continue with your current group.
        </EmptyState>
      ),
    },
    {
      id: "overview",
      label: "Route",
      icon: "route",
      content: (
        <div className="ride-panel-stack">
          <RideRouteMap
            key={`${pool.id}:${pool.route_version}:${routeStops.length}`}
            config={config}
            stops={mapStops}
            {...(pool.route?.geometry
              ? { geometry: pool.route.geometry }
              : {})}
          />

          {hasConfirmedCoRider && !pool.route ? (
            <EmptyState icon="route" title="Route not ready">
              {current
                ? "Stops appear once the shared route is agreed."
                : "Resolve membership changes before using a shared route."}
            </EmptyState>
          ) : (
            <div className="ride-panel-block">
              <div className="ride-panel-block-head">
                <h3>Stop order</h3>
                {pool.route ? (
                  <span className="ride-panel-metric">
                    {(pool.route.distanceM / 1000).toFixed(1)} km ·{" "}
                    {Math.ceil(pool.route.durationS / 60)} min
                  </span>
                ) : null}
              </div>
              <p className="field-help ride-route-stop-hint">
                {hasConfirmedCoRider
                  ? "Updates when a join request is accepted."
                  : "Your pickup and drop. Shared stops appear after a co-rider joins."}
              </p>
              <ol className="stop-list route-timeline">
                {routeStops.map((stop, i) => (
                  <li key={`${stop.riderId}:${stop.kind}:${i}`}>
                    <span className="stop-number" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <strong>
                        {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"} ·{" "}
                        {riderName(stop.riderId)}
                      </strong>
                      <p>{stop.point.label}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {hasBooking ? (
            <BookingPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              timeZone={zone}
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
          {!hasBooking && !hasTravel && hasConfirmedCoRider && current ? (
            <EmptyState
              icon="rides"
              title="Cab comes next"
            >
              Choose a booker and add cab details after co-riders are locked.
            </EmptyState>
          ) : null}

          {needsMembershipHelp ? (
            <LeaveReplan
              pool={pool}
              session={session}
              active={ready}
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
        <div className="ride-panel-stack">
          {hasFare ? (
            <FarePanel
              poolId={pool.id}
              version={pool.version}
              routeVersion={pool.route_version}
              riders={pool.riders}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}
          {hasSettlement ? (
            <SettlementPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          ) : null}
          {!hasFare ? (
            <EmptyState icon="wallet" title="Fare not ready yet">
              Record the fare once the journey begins.
            </EmptyState>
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
                className="ride-detail-id"
                title={pool.id}
              >
                Ride {shortRideId(pool.id)}
              </h2>
              <p className="ride-detail-when">
                {localTimeCompact(pool.departure_start, zone)}
                <span aria-hidden="true"> · </span>
                {label}
              </p>
            </div>
            <Button
              type="button"
              emphasis="ghost"
              className="ride-detail-icon-btn"
              busy={busy}
              disabled={state !== "ready"}
              onClick={onRefresh}
              aria-label="Refresh ride"
            >
              <Icon name="refresh" />
            </Button>
          </header>

          {!chatFocused ? (
            <>
              <div
                className="ride-pin-route"
                aria-label="Pickup and destination"
              >
                <div className="ride-pin-row">
                  <span
                    className="ride-pin ride-pin--pickup"
                    aria-hidden="true"
                  />
                  <p className="ride-pin-text">
                    <span className="ride-pin-label">From</span>
                    <span className="ride-pin-value">
                      {myRide.pickup.label}
                    </span>
                  </p>
                </div>
                <div className="ride-pin-row">
                  <span
                    className="ride-pin ride-pin--drop"
                    aria-hidden="true"
                  />
                  <p className="ride-pin-text">
                    <span className="ride-pin-label">To</span>
                    <span className="ride-pin-value">{myRide.drop.label}</span>
                  </p>
                </div>
              </div>

              {pool.status === "OPEN" ? (
                <p className="field-help ride-detail-note">
                  {listingClosed
                    ? "Listing closed to new riders. Refresh for the latest status."
                    : `Open until ${localTimeCompact(new Date(listingClosesAt).toISOString(), zone)}.`}
                </p>
              ) : null}

              {!current ? (
                <Status error>
                  {pool.plan_state === "NEEDS_REPLAN"
                    ? "Route needs replanning after a membership change."
                    : "Proposed route needs member consent."}{" "}
                  Do not travel on the earlier route.
                </Status>
              ) : null}

              {canLeave ? (
                <div className="ride-detail-actions">
                  <Button
                    type="button"
                    intent="danger"
                    emphasis="outline"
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
            </>
          ) : null}
        </div>

        <Workspace
          items={items}
          label="Ride sections"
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
