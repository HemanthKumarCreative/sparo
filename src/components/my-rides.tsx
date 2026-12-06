"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MemberPool, OwnJoinRequest } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { deviceTimeZone, localTimestamp } from "../lib/time-zone";
import { Button, ConfirmDialog, Status } from "./ui";
import { ScheduledListings } from "./scheduled-listings";

import { RideDashboard } from "./ride-dashboard";
import { Disclosure, EmptyState, Icon } from "./workspace-ui";

const poolLabels: Record<MemberPool["status"], string> = {
  OPEN: "Waiting for co-riders",
  LOCKED: "Co-riders confirmed",
  BOOKING_IN_PROGRESS: "Cab booking in progress",
  CAB_CONFIRMED: "Cab confirmed",
  IN_TRANSIT: "Journey in progress",
  COMPLETED: "Journey completed",
  SETTLED: "Settled",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};
const requestLabels: Record<OwnJoinRequest["status"], string> = {
  PENDING: "Waiting for a response",
  ACCEPTED: "Request accepted",
  DECLINED: "Request declined",
  EXPIRED: "Request expired",
  SUPERSEDED: "Request replaced by a newer ride decision",
};
export function MyRides({
  session,
  active,
  onPlan,
  config,
}: {
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  onPlan: () => void;
  config: MapConfig | null;
}) {
  const { api, publish, fail, state } = session;
  const [pool, setPool] = useState<MemberPool | null>(null),
    [requests, setRequests] = useState<OwnJoinRequest[]>([]),
    [truncated, setTruncated] = useState(false),
    [checkedAt, setCheckedAt] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [cancelOpen, setCancelOpen] = useState(false),
    [cancelBusy, setCancelBusy] = useState(false),
    [cancelMessage, setCancelMessage] = useState(""),
    [uncertain, setUncertain] = useState(false),
    [zone] = useState(deviceTimeZone),
    [now, setNow] = useState(Date.now);
  const title = useRef<HTMLHeadingElement>(null),
    read = useRef<AbortController | null>(null),
    write = useRef<AbortController | null>(null),
    mounted = useRef(true),
    cancellation = useRef<{ id: string; version: number; key: string } | null>(
      null,
    );
  const refresh = useCallback(async () => {
    if (read.current || write.current || !active || state !== "ready") return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const profile = await api.me(controller.signal);
      const [history, current] = await Promise.all([
        api.ownJoinRequests(controller.signal),
        profile.pool_id
          ? api.pool(profile.pool_id, controller.signal)
          : Promise.resolve(null),
      ]);
      if (controller.signal.aborted || !mounted.current) return;
      publish(profile);
      setPool(current);
      setRequests(history.requests);
      setTruncated(history.truncated);
      setCheckedAt(new Date().toISOString());
      setNow(Date.now());
      if (cancellation.current && current?.id !== cancellation.current.id) {
        cancellation.current = null;
        setUncertain(false);
        setCancelOpen(false);
      }
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      setPool(null);
      setRequests([]);
      setCheckedAt("");
      setMessage(errorText(error));
    } finally {
      if (read.current === controller) {
        read.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }, [active, state, api, publish, fail]);
  useEffect(() => {
    if (active) title.current?.focus();
  }, [active]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      read.current?.abort();
      write.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active || state !== "ready") {
      read.current?.abort();
      read.current = null;
      setBusy(false);
      setCheckedAt("");
      return;
    }
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const resume = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void refresh();
      }
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", resume);
      read.current?.abort();
      read.current = null;
    };
  }, [active, state, refresh]);
  async function cancel() {
    if (write.current || state !== "ready" || (!pool && !cancellation.current))
      return;
    cancellation.current ??= {
      id: pool!.id,
      version: pool!.version,
      key: crypto.randomUUID(),
    };
    const command = cancellation.current,
      controller = new AbortController();
    write.current = controller;
    read.current?.abort();
    read.current = null;
    setBusy(false);
    setCancelBusy(true);
    setCancelMessage("");
    try {
      await api.cancelPool(
        command.id,
        command.version,
        command.key,
        controller.signal,
      );
      if (!mounted.current || controller.signal.aborted) return;
      cancellation.current = null;
      setUncertain(false);
      setCancelOpen(false);
      setPool(null);
      write.current = null;
      setCancelBusy(false);
      await refresh();
    } catch (error) {
      if (!mounted.current || controller.signal.aborted) return;
      fail(error);
      const unknown =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status >= 500;
      setUncertain(unknown);
      if (!unknown) {
        cancellation.current = null;
        setCancelOpen(false);
        write.current = null;
        setCancelBusy(false);
        await refresh();
        setMessage(errorText(error));
      } else
        setCancelMessage(
          "Cancellation could not be confirmed. Retry to check the same cancellation; no second command will be created.",
        );
    } finally {
      if (write.current === controller) {
        write.current = null;
        if (mounted.current) setCancelBusy(false);
      }
    }
  }
  const fresh =
    !!checkedAt && now - Date.parse(checkedAt) < 30000 && state === "ready";
  return (
    <div className="my-rides">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Your journeys</p>
          <h1 ref={title} tabIndex={-1}>
            My rides
          </h1>
          <p className="intro">
            Your next departure, your co-riders, and everything along the way.
          </p>
        </div>
        <div className="actions">
          <Button
            type="button"
            emphasis="outline"
            busy={busy}
            disabled={state !== "ready" || cancelBusy}
            onClick={() => void refresh()}
          >
            Refresh rides
          </Button>
          <Button type="button" emphasis="ghost" onClick={onPlan}>
            Find another ride
          </Button>
        </div>
      </header>
      {message && <Status error>{message}</Status>}
      {uncertain && (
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
      )}
      {!checkedAt && busy && (
        <Status>Checking your current ride and requests…</Status>
      )}
      {checkedAt && (
        <>
          <p className="field-help">
            Last checked {localTimestamp(checkedAt, zone)}. Refreshes while this
            screen is open.
          </p>
          {!fresh && (
            <Status error>
              This view is out of date. Refresh before changing your ride.
            </Status>
          )}
          {pool ? (
            <RideDashboard
              key={pool.id}
              pool={pool}
              session={session}
              active={active}
              fresh={fresh}
              busy={busy}
              now={now}
              zone={zone}
              label={poolLabels[pool.status]}
              onChanged={refresh}
              config={config}
              onCancel={() => {
                setCancelMessage("");
                setCancelOpen(true);
              }}
            />
          ) : (
            <EmptyState
              title="Your next journey starts here"
              action={
                <Button type="button" onClick={onPlan}>
                  Plan your first ride <Icon name="arrow" />
                </Button>
              }
            >
              You have no active ride. Choose your route to find co-riders, or
              plan a departure for later.
            </EmptyState>
          )}
          <Disclosure
            title={`Your join requests (${requests.length})`}
            open={requests.some((item) => item.status === "PENDING")}
          >
            <section aria-label="Your join requests">
              <h2>Your join requests</h2>
              {!requests.length && <p>You have not sent any join requests.</p>}
              {truncated && (
                <p className="field-help">
                  Showing your 50 most recent requests, with pending requests
                  first.
                </p>
              )}
              <ul className="request-list">
                {requests.map((item) => {
                  const status =
                    item.status === "PENDING" &&
                    now >= Date.parse(item.expiresAt)
                      ? "EXPIRED"
                      : item.status;
                  return (
                    <li className="match-card" key={item.requestId}>
                      <h3>{requestLabels[status]}</h3>
                      {item.preview ? (
                        <p>
                          Your proposed drive:{" "}
                          {(item.preview.rider.distanceM / 1000).toFixed(1)} km
                          · about {Math.ceil(item.preview.rider.durationS / 60)}{" "}
                          min. Static road estimate.
                        </p>
                      ) : (
                        <p>
                          Route details are unavailable for this earlier
                          request.
                        </p>
                      )}
                      {status === "PENDING" ? (
                        <p>
                          The host and any affected co-rider must agree. Expires{" "}
                          {localTimestamp(item.expiresAt, zone)}. No seat is
                          reserved yet.
                        </p>
                      ) : status === "ACCEPTED" ? (
                        <p>
                          {pool?.id === item.poolId
                            ? "Your current ride is shown above."
                            : "Accepted earlier. Your current membership is shown above; this request does not create another active ride."}
                        </p>
                      ) : (
                        <p>
                          No seat was reserved by this request. Find another
                          ride to review a current route and send a new request.
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </Disclosure>
        </>
      )}
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => {
          setCancelOpen(false);
          if (uncertain) void refresh();
        }}
        onConfirm={() => void cancel()}
        busy={cancelBusy}
        message={cancelMessage}
        title="Cancel your unmatched live pool?"
        description="Your listing will stop accepting requests. Your trip draft stays saved so you can search again."
        confirmLabel={uncertain ? "Retry cancellation" : "Cancel live pool"}
        cancelLabel={uncertain ? "Check current status" : "Keep live pool"}
      />
      <ScheduledListings session={session} active={active} timeZone={zone} />
    </div>
  );
}
