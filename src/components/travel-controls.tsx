"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { TravelAction, TravelView } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { Button, ConfirmDialog, Status } from "./ui";

export function TravelControls({
  poolId,
  version,
  session,
  active,
  onChanged,
}: {
  poolId: string;
  version: number;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  onChanged: () => Promise<void>;
}) {
  const { api, fail, state } = session;
  const [travel, setTravel] = useState<TravelView | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [interruptOpen, setInterruptOpen] = useState(false);
  const [interruptReason, setInterruptReason] = useState("");
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current) return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const view = await api.poolTravel(poolId, controller.signal);
      if (controller.signal.aborted) return;
      setTravel(view);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.code === "INVALID_STATE") {
        setTravel(null);
        return;
      }
      fail(error);
      setTravel(null);
      setMessage(errorText(error));
    } finally {
      if (read.current === controller) {
        read.current = null;
        setBusy(false);
      }
    }
  }, [active, state, api, poolId, fail]);
  useEffect(() => {
    void load();
    return () => read.current?.abort();
  }, [load, poolId, version]);
  const run = async (body: TravelAction) => {
    if (write.current || state !== "ready" || !travel) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      await api.updateTravel(
        poolId,
        body,
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      await onChanged();
      await load();
    } catch (error) {
      if (controller.signal.aborted) return;
      fail(error);
      setMessage(errorText(error));
    } finally {
      if (write.current === controller) {
        write.current = null;
        setBusy(false);
      }
    }
  };
  if (!travel && !message) return null;
  if (!travel) return message ? <Status error>{message}</Status> : null;
  const deadline = travel.pickupDeadline;
  return (
    <section aria-label="Travel progress" className="travel-controls">
      <h3>Journey progress</h3>
      {message && <Status error>{message}</Status>}
      {travel.interruptReason && (
        <Status error>Interrupted: {travel.interruptReason}</Status>
      )}
      {deadline && (
        <Status>
          Pickup wait for rider {deadline.riderId}:{" "}
          {deadline.noShowDue
            ? "deadline passed — co-riders may report a no-show"
            : `${deadline.secondsRemaining}s remaining`}
          {deadline.extended ? " · extended once" : ""}
        </Status>
      )}
      <ol className="stop-list">
        {travel.stops.map((stop, i) => (
          <li key={stop.id}>
            <strong>
              {i + 1}. {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"} ·{" "}
              {stop.riderId}
              {stop.completed ? " · done" : " · next"}
            </strong>
            <p>{stop.point.label}</p>
          </li>
        ))}
      </ol>
      {travel.canArrive && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void run({
              action: "ARRIVE",
              expectedVersion: travel.version,
              arrivedConfirmed: true,
            })
          }
        >
          Cab arrived at pickup
        </Button>
      )}
      {travel.canExtendDeadline && deadline && (
        <Button
          type="button"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() =>
            void run({
              action: "EXTEND_DEADLINE",
              expectedVersion: travel.version,
              deadlineGeneration: deadline.generation,
              extendConfirmed: true,
            })
          }
        >
          Agree extra pickup time
        </Button>
      )}
      {travel.canBoard && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void run({ action: "BOARD", expectedVersion: travel.version })
          }
        >
          I boarded
        </Button>
      )}
      {travel.canStartTransit && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void run({
              action: "START_TRANSIT",
              expectedVersion: travel.version,
              startConfirmed: true,
            })
          }
        >
          Start journey
        </Button>
      )}
      {travel.canMarkDrop && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void run({ action: "MARK_DROP", expectedVersion: travel.version })
          }
        >
          Mark my drop-off
        </Button>
      )}
      {travel.canReportNoShow && deadline && (
        <Button
          type="button"
          intent="danger"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() =>
            void run({
              action: "NO_SHOW_REMOVE",
              expectedVersion: travel.version,
              subjectId: deadline.riderId,
              deadlineGeneration: deadline.generation,
              removalConfirmed: true,
            })
          }
        >
          Remove rider after no-show
        </Button>
      )}
      {travel.canComplete && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void run({
              action: "COMPLETE",
              expectedVersion: travel.version,
              completeConfirmed: true,
            })
          }
        >
          Complete journey
        </Button>
      )}
      {travel.canInterrupt && (
        <>
          <Button
            type="button"
            intent="danger"
            emphasis="outline"
            disabled={!active || busy}
            onClick={() => setInterruptOpen(true)}
          >
            Interrupt journey
          </Button>
          <ConfirmDialog
            open={interruptOpen}
            onClose={() => setInterruptOpen(false)}
            busy={busy}
            title="Interrupt this journey?"
            description="Record why the trip ended early. Settlement is handled separately."
            confirmLabel="Interrupt"
            cancelLabel="Continue journey"
            message=""
            onConfirm={() =>
              void run({
                action: "INTERRUPT",
                expectedVersion: travel.version,
                reason: interruptReason.trim() || "Journey interrupted",
                interruptConfirmed: true,
              }).then(() => setInterruptOpen(false))
            }
          >
            <label>
              Reason
              <textarea
                value={interruptReason}
                onChange={(e) => setInterruptReason(e.target.value)}
                maxLength={300}
              />
            </label>
          </ConfirmDialog>
        </>
      )}
    </section>
  );
}
