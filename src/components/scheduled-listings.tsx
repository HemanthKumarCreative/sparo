"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScheduledListing } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { localTimestamp } from "../lib/time-zone";
import { Button, ConfirmDialog, Status } from "./ui";
import { ScheduleManage } from "./schedule-manage";

const labels: Record<ScheduledListing["status"], string> = {
  OPEN: "Scheduled",
  RECONFIRMED: "Readiness reconfirmed",
  ACTIVATED: "Activated as a live pool",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};
export function ScheduledListings({
  session,
  active,
  timeZone,
}: {
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  timeZone: string;
}) {
  const { api, state, fail } = session;
  const [listings, setListings] = useState<ScheduledListing[]>([]),
    [loaded, setLoaded] = useState(false),
    [truncated, setTruncated] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [target, setTarget] = useState<ScheduledListing | null>(null),
    [sending, setSending] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [dialogOpen, setDialogOpen] = useState(false),
    [cancelMessage, setCancelMessage] = useState(""),
    [manage, setManage] = useState<ScheduledListing | null>(null);
  const read = useRef<AbortController | null>(null),
    write = useRef<AbortController | null>(null),
    mounted = useRef(true),
    pending = useRef<{ id: string; version: number; key: string } | null>(null);
  const refresh = useCallback(async () => {
    if (
      !active ||
      state !== "ready" ||
      read.current ||
      write.current ||
      pending.current
    )
      return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = await api.schedules(controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setListings(result.listings);
      setTruncated(result.truncated);
      setLoaded(true);
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        fail(error);
        setLoaded(false);
        setListings([]);
        setMessage(errorText(error));
      }
    } finally {
      if (read.current === controller) {
        read.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }, [active, state, api, fail]);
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
      return;
    }
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15000);
    return () => {
      clearInterval(timer);
      read.current?.abort();
      read.current = null;
    };
  }, [active, state, refresh]);
  async function cancel() {
    if (!active || state !== "ready" || write.current || !target) return;
    pending.current ??= {
      id: target.id,
      version: target.version,
      key: crypto.randomUUID(),
    };
    const command = pending.current,
      controller = new AbortController();
    write.current = controller;
    read.current?.abort();
    read.current = null;
    setBusy(false);
    setSending(true);
    setCancelMessage("");
    try {
      await api.cancelSchedule(
        command.id,
        command.version,
        command.key,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      pending.current = null;
      setUncertain(false);
      setTarget(null);
      setDialogOpen(false);
      write.current = null;
      setSending(false);
      await refresh();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      const unknown =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status >= 500;
      setUncertain(unknown);
      if (unknown)
        setCancelMessage(
          "Cancellation could not be confirmed. Retry the same cancellation to recover its result.",
        );
      else {
        pending.current = null;
        setTarget(null);
        setDialogOpen(false);
        write.current = null;
        setSending(false);
        await refresh();
        setMessage(errorText(error));
      }
    } finally {
      if (write.current === controller) {
        write.current = null;
        if (mounted.current) setSending(false);
      }
    }
  }
  if (manage)
    return (
      <ScheduleManage
        session={session}
        listing={manage}
        timeZone={timeZone}
        onClose={() => setManage(null)}
        onChanged={() => {
          void refresh();
        }}
      />
    );

  return (
    <section aria-label="Your scheduled trips" className="scheduled-listings">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Plan ahead</p>
          <h2>Your scheduled trips</h2>
        </div>
        <Button
          type="button"
          emphasis="outline"
          busy={busy}
          disabled={state !== "ready" || sending || !!pending.current}
          onClick={() => void refresh()}
        >
          Refresh scheduled trips
        </Button>
      </div>
      {message && <Status error>{message}</Status>}
      {uncertain && (
        <Status error>
          Schedule cancellation is unconfirmed.{" "}
          <Button
            type="button"
            emphasis="outline"
            onClick={() => setDialogOpen(true)}
          >
            Resolve schedule cancellation
          </Button>
        </Status>
      )}
      {loaded && !listings.length && (
        <p>
          You have no scheduled trips. Choose Scheduled in Plan a ride to review
          a future trip.
        </p>
      )}
      {truncated && (
        <p>Showing up to 100 trips, with upcoming active listings first.</p>
      )}
      <ul className="request-list">
        {listings.map((listing) => {
          const expired =
            ["OPEN", "RECONFIRMED"].includes(listing.status) &&
            Date.parse(listing.departure_end) <= Date.now();
          return (
            <li className="match-card" key={listing.id}>
              <h3>
                {expired ? "Pickup window ended" : labels[listing.status]}
              </h3>
              <div className="schedule-route">
                <p>
                  <span>From</span>
                  {listing.trip.pickup.label}
                </p>
                <p>
                  <span>To</span>
                  {listing.trip.drop.label}
                </p>
              </div>
              <p>
                {localTimestamp(listing.departure_start, timeZone)} to{" "}
                {localTimestamp(listing.departure_end, timeZone)}.
              </p>
              <p>
                {listing.trip.seatsNeeded}{" "}
                {listing.trip.seatsNeeded === 1 ? "seat" : "seats"} ·{" "}
                {listing.trip.luggageUnits} luggage units.
              </p>
              {listing.flight_number && (
                <p>
                  Flight note: {listing.flight_number}. Delays are not tracked
                  automatically.
                </p>
              )}
              {listing.status === "ACTIVATED" && (
                <p>Your current live membership is shown above.</p>
              )}
              {!expired && ["OPEN", "RECONFIRMED"].includes(listing.status) && (
                <div className="action-row">
                  <Button
                    type="button"
                    emphasis="outline"
                    disabled={state !== "ready" || !!pending.current || busy}
                    onClick={() => setManage(listing)}
                  >
                    Manage matches and activation
                  </Button>
                  <Button
                    type="button"
                    emphasis="outline"
                    intent="danger"
                    disabled={state !== "ready" || !!pending.current || busy}
                    onClick={() => {
                      setTarget(listing);
                      setDialogOpen(true);
                      setCancelMessage("");
                    }}
                  >
                    Cancel scheduled trip
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={dialogOpen && !!target}
        onClose={() => {
          setDialogOpen(false);
          if (!uncertain) setTarget(null);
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
  );
}
