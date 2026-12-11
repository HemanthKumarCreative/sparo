"use client";
import type { MemberPool } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import type { useRiderSession } from "../lib/use-rider-session";
import { localTimestamp } from "../lib/time-zone";
import { Button, Status } from "./ui";
import {
  Disclosure,
  EmptyState,
  Workspace,
  type WorkspaceItem,
} from "./workspace-ui";
import { JoinInbox } from "./join-inbox";
import { LiveRoom } from "./live-room";
import { BookingPanel } from "./booking-panel";
import { TravelControls } from "./travel-controls";
import { FarePanel } from "./fare-panel";
import { SettlementPanel } from "./settlement-panel";
import { LeaveReplan } from "./leave-replan";
import { ReportHelp } from "./report-help";
import { FeedbackPanel } from "./feedback-panel";
import { BlocksPanel } from "./blocks-panel";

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
  onCancel,
  config,
}: {
  pool: MemberPool;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  fresh: boolean;
  busy: boolean;
  now: number;
  zone: string;
  label: string;
  onChanged: () => Promise<void>;
  onCancel: () => void;
  config: MapConfig | null;
}) {
  const ready = active && fresh;
  const current = pool.plan_state === "CURRENT";
  const inStatus = (...statuses: MemberPool["status"][]) =>
    statuses.includes(pool.status);
  const hasChat = inStatus(
    "OPEN",
    "LOCKED",
    "BOOKING_IN_PROGRESS",
    "CAB_CONFIRMED",
    "IN_TRANSIT",
  );
  const hasBooking =
    current && inStatus("LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED");
  const hasTravel =
    current && inStatus("CAB_CONFIRMED", "IN_TRANSIT", "COMPLETED");
  const hasFare = current && inStatus("IN_TRANSIT", "COMPLETED", "SETTLED");
  const hasSettlement = current && inStatus("COMPLETED", "SETTLED");
  const stages = ["Co-riders", "Cab", "On the way", "Complete"];
  const stage = inStatus("COMPLETED", "SETTLED")
    ? 3
    : inStatus("IN_TRANSIT")
      ? 2
      : inStatus("LOCKED", "BOOKING_IN_PROGRESS", "CAB_CONFIRMED")
        ? 1
        : 0;
  const items: WorkspaceItem[] = [
    {
      id: "overview",
      label: "Overview",
      icon: "route",
      content: (
        <>
          {pool.route && current && (
            <>
              <div className="section-heading">
                <h3>Agreed stop order</h3>
                <span className="badge">
                  {(pool.route.distanceM / 1000).toFixed(1)} km ·{" "}
                  {Math.ceil(pool.route.durationS / 60)} min
                </span>
              </div>
              <ol className="stop-list route-timeline">
                {pool.route.stops.map((stop, i) => (
                  <li key={`${stop.riderId}:${stop.kind}`}>
                    <span className="stop-number" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <strong>
                        {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"} ·{" "}
                        {stop.riderId === session.profile?.id
                          ? "You"
                          : `Co-rider ${pool.riders.findIndex((r) => r.riderId === stop.riderId) + 1}`}
                      </strong>
                      <p>{stop.point.label}</p>
                      <p className="coordinates field-help">
                        {stop.point.lat.toFixed(6)}, {stop.point.lng.toFixed(6)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="field-help">
                Exact pins are visible to members only. Check curb and terminal
                access before meeting. Drive times exclude live traffic.
              </p>
            </>
          )}
          {inStatus("OPEN", "LOCKED") && (
            <JoinInbox
              key={pool.id}
              pool={pool}
              session={session}
              active={ready}
              timeZone={zone}
              onChanged={onChanged}
            />
          )}
          <Disclosure title="Manage membership & route" open={!current}>
            {pool.status === "OPEN" &&
              pool.riders.length === 1 &&
              pool.host_id === session.profile?.id &&
              !pool.booker_id && (
                <Button
                  type="button"
                  intent="danger"
                  emphasis="outline"
                  disabled={!fresh || busy}
                  onClick={onCancel}
                >
                  Cancel live pool
                </Button>
              )}
            <LeaveReplan
              pool={pool}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          </Disclosure>
        </>
      ),
    },
    {
      id: "cab",
      label: "Cab & travel",
      icon: "rides",
      content: (
        <>
          {hasBooking && (
            <BookingPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              timeZone={zone}
              onChanged={onChanged}
            />
          )}
          {hasTravel && (
            <TravelControls
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          )}
          {!hasBooking && !hasTravel && (
            <EmptyState
              icon="rides"
              title={current ? "Your cab comes next" : "Agree the route first"}
            >
              {current
                ? "Once co-riders are confirmed, choose who will book the cab. Add the vehicle details here and keep everyone updated."
                : "Review membership changes in Overview before arranging a cab."}
            </EmptyState>
          )}
        </>
      ),
    },
    ...(hasChat
      ? [
          {
            id: "chat",
            label: "Chat & location",
            icon: "chat" as const,
            content: (
              <LiveRoom
                key={pool.id}
                pool={pool}
                session={session}
                active={ready}
                config={config}
              />
            ),
          },
        ]
      : []),
    {
      id: "money",
      label: "Fare & payments",
      icon: "wallet",
      content: (
        <>
          {hasFare && (
            <FarePanel
              poolId={pool.id}
              version={pool.version}
              routeVersion={pool.route_version}
              riders={pool.riders}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          )}
          {hasSettlement && (
            <SettlementPanel
              poolId={pool.id}
              version={pool.version}
              session={session}
              active={ready}
              onChanged={onChanged}
            />
          )}
          {!hasFare && (
            <EmptyState icon="wallet" title="Shared costs, in one place">
              Record the fare once your journey begins. After the trip, review
              each share and confirm settlement here.
            </EmptyState>
          )}
        </>
      ),
    },
    {
      id: "safety",
      label: "Safety & feedback",
      icon: "shield",
      content: (
        <>
          {inStatus(
            "LOCKED",
            "BOOKING_IN_PROGRESS",
            "CAB_CONFIRMED",
            "IN_TRANSIT",
            "COMPLETED",
            "SETTLED",
          ) ? (
            <ReportHelp pool={pool} session={session} active={ready} />
          ) : (
            <EmptyState icon="shield" title="Travel with care">
              Check the meeting point and cab details with your co-riders. Trip
              reporting is available after co-riders are confirmed. For
              immediate danger, contact your local emergency service.
            </EmptyState>
          )}
          <FeedbackPanel pool={pool} session={session} active={ready} />
          <BlocksPanel
            session={session}
            active={ready}
            candidates={pool.riders
              .filter((rider) => rider.riderId !== session.profile?.id)
              .map((rider, index) => ({
                id: rider.riderId,
                label: `Co-rider ${index + 1}`,
              }))}
          />
        </>
      ),
    },
  ];
  return (
    <section aria-label="Current ride" className="member-pool surface">
      <header className="ride-heading">
        <div>
          <p className="eyebrow">Your current ride</p>
          <h2>{label}</h2>
          <p>
            {pool.riders.length} rider{" "}
            {pool.riders.length === 1 ? "account" : "accounts"} ·{" "}
            {pool.host_id === session.profile?.id
              ? "You are the host"
              : "You are a member"}
          </p>
        </div>
        <span className="badge">
          {pool.status.replaceAll("_", " ").toLowerCase()}
        </span>
      </header>
      <p className="pickup-window">
        <strong>Pickup window</strong>
        <span>
          {localTimestamp(pool.departure_start, zone)} to{" "}
          {localTimestamp(pool.departure_end, zone)}
        </span>
      </p>
      {!inStatus("CANCELLED", "EXPIRED") && (
        <ol className="journey-progress" aria-label="Ride progress">
          {stages.map((name, i) => (
            <li
              key={name}
              aria-current={stage === i ? "step" : undefined}
              data-complete={i < stage}
            >
              <span aria-hidden="true">{i < stage ? "✓" : i + 1}</span>
              {name}
            </li>
          ))}
        </ol>
      )}
      {pool.status === "OPEN" && (
        <p className="field-help">
          {now >=
          Math.min(
            Date.parse(pool.discovery_expires_at),
            Date.parse(pool.departure_end),
          )
            ? "This listing is no longer discoverable. Refresh for its latest status."
            : `Listing closes by ${localTimestamp(new Date(Math.min(Date.parse(pool.discovery_expires_at), Date.parse(pool.departure_end))).toISOString(), zone)}.`}
        </p>
      )}
      {!current && (
        <Status error>
          {pool.plan_state === "NEEDS_REPLAN"
            ? "The route needs replanning after a membership change."
            : "The proposed route needs member consent."}{" "}
          Do not travel using the earlier route.
        </Status>
      )}
      <Workspace items={items} label="Manage current ride" />
    </section>
  );
}
