"use client";
import { createId } from "@/lib/id"
import { useEffect, useRef, useState } from "react";
import type { ScheduleDetails } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
import { errorText, isUncertainMutation } from "../lib/api";
import { pickupWindow } from "../lib/time-zone";
import { Button, Status } from "./ui";

export function SchedulePublish({
  details,
  timeZone,
  session,
  active,
  onOpenRides,
  onPublished,
  onPendingChange,
}: {
  details: ScheduleDetails;
  timeZone: string;
  session: RiderSession;
  active: boolean;
  onOpenRides: () => void;
  onPublished?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [uncertain, setUncertain] = useState(false);
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!active || !title.current) return
    title.current.focus({ preventScroll: true })
    title.current.closest(".rider-app-main")?.scrollTo({ top: 0, behavior: "instant" })
  }, [active])
  const pending = useRef<{ key: string; details: ScheduleDetails } | null>(
      null,
    ),
    request = useRef<AbortController | null>(null),
    mounted = useRef(true);
  useEffect(() => {
    onPendingChange?.(busy || uncertain);
  }, [busy, uncertain, onPendingChange]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);
  async function publish() {
    if (!active || session.state !== "ready" || request.current) return;
    pending.current ??= { key: createId(), details };
    const command = pending.current,
      controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    try {
      await session.api.createSchedule(
        command.details,
        command.key,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      pending.current = null;
      setUncertain(false);
      onPublished?.();
      onOpenRides();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      session.fail(error);
      const unknown = isUncertainMutation(error, uncertain);
      setUncertain(unknown);
      if (!unknown) pending.current = null;
      setMessage(
        unknown
          ? "Publishing could not be confirmed. Retry the same request or open My rides to check the saved schedule."
          : errorText(error),
      );
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }
  return (
    <section
      className="schedule-review grid gap-4 rounded-[var(--radius-panel)] border border-border bg-surface p-4"
      aria-label="Scheduled trip review"
    >
      <h2 ref={title} tabIndex={-1}>Review your scheduled trip</h2>
      <p>{pickupWindow(details.trip.departureWindow.start, details.trip.departureWindow.end, timeZone)}</p>
      <p>
        {details.trip.seatsNeeded}{" "}
        {details.trip.seatsNeeded === 1 ? "seat" : "seats"} ·{" "}
        {details.trip.luggageUnits} luggage {details.trip.luggageUnits === 1 ? "unit" : "units"}.
      </p>
      {details.flightNumber && (
        <p>
          Flight note: {details.flightNumber}. Flight delays are not tracked
          automatically.
        </p>
      )}
      <p>
        Reconfirm in My rides near departure. You can cancel there too.
        Publishing an upcoming trip reserves no cab, co-rider or fare.
      </p>
      {message && <Status error>{message}</Status>}
      <div className="flex flex-wrap items-center gap-[0.7rem] max-[799px]:items-stretch max-[799px]:[&_.button]:flex-1">
        <Button
          type="button"
          busy={busy}
          disabled={!active || session.state !== "ready"}
          onClick={() => void publish()}
        >
          {uncertain ? "Retry scheduled publishing" : "Publish scheduled trip"}
        </Button>
        <Button type="button" emphasis="outline" disabled={busy} onClick={onOpenRides}>
          My rides
        </Button>
      </div>
    </section>
  );
}
