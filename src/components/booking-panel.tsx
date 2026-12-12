"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { BookingView } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { errorText } from "../lib/api";
import { localTimestamp } from "../lib/time-zone";
import { Button, ConfirmDialog, Status } from "./ui";
import { StopHelper } from "./stop-helper";

export function BookingPanel({
  poolId,
  version,
  session,
  active,
  timeZone,
  onChanged,
}: {
  poolId: string;
  version: number;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  timeZone: string;
  onChanged: () => Promise<void>;
}) {
  const { api, fail, state, profile } = session;
  const actor = profile?.id ?? "";
  const [booking, setBooking] = useState<BookingView | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [releaseReason, setReleaseReason] = useState("");
  const [plate, setPlate] = useState("");
  const [model, setModel] = useState("");
  const [provider, setProvider] = useState("");
  const [transferRecipient, setTransferRecipient] = useState("");
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current) return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const view = await api.poolBooking(poolId, controller.signal);
      if (controller.signal.aborted) return;
      setBooking(view);
    } catch (error) {
      if (controller.signal.aborted) return;
      fail(error);
      setBooking(null);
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
  const mutate = async (body: unknown, onSuccess?: () => void) => {
    if (write.current || state !== "ready" || !booking) return;
    const controller = new AbortController();
    write.current = controller;
    read.current?.abort();
    setBusy(true);
    setMessage("");
    try {
      await api.updateBooking(
        poolId,
        body,
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      onSuccess?.();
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
  const confirmCab = async () => {
    if (write.current || state !== "ready" || !booking) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      await api.confirmCab(
        poolId,
        {
          expectedVersion: booking.version,
          plate: plate.trim(),
          model: model.trim(),
          provider: provider.trim(),
          etaAt: new Date().toISOString(),
          bookingConfirmed: true,
        },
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
  if (!booking && busy) return <Status>Loading booking details…</Status>;
  if (!booking) return message ? <Status error>{message}</Status> : null;
  const ownerName =
    booking.members.find((m) => m.id === booking.bookerId)?.displayName ??
    "Unassigned";
  const transferTargets = booking.members.filter((m) => m.id !== actor);
  const canRequestTransfer =
    booking.canManage && !booking.transfer && transferTargets.length > 0;
  const canDeclineTransfer =
    !!booking.transfer && booking.transfer.recipientId === actor;
  const canCancelTransfer =
    !!booking.transfer && booking.transfer.fromId === actor;
  return (
    <section aria-label="Cab booking" className="booking-panel">
      <h3>Cab booking</h3>
      {message && <Status error>{message}</Status>}
      {booking.bookerId ? (
        <p>
          Booking lead:{" "}
          <strong>{booking.bookerId === actor ? "You" : ownerName}</strong>
        </p>
      ) : (
        <p>No one has claimed booking responsibility yet.</p>
      )}
      {booking.suggestedBookerId && !booking.bookerId && (
        <p className="field-help">
          Suggested booker:{" "}
          {
            booking.members.find((m) => m.id === booking.suggestedBookerId)
              ?.displayName
          }
          {" · "}
          {booking.suggestionReason === "FINAL_DROP"
            ? "final drop-off"
            : "longest solo route"}
          . Suggestion only — claim explicitly if you will book.
        </p>
      )}
      {booking.transfer && (
        <Status>
          Transfer pending until{" "}
          {localTimestamp(booking.transfer.expiresAt, timeZone)}.
          {booking.canAcceptTransfer
            ? " You may accept or decline responsibility below."
            : canCancelTransfer
              ? " You can cancel this transfer while it is pending."
              : " Waiting for the named recipient."}
        </Status>
      )}
      {booking.cab && (
        <p>
          Cab reported: {booking.cab.plate} · {booking.cab.model} (
          {booking.cab.provider}). Rider-reported only — not independently
          verified.
        </p>
      )}
      <StopHelper booking={booking} actorId={actor} />
      {booking.canClaim && (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() =>
            void mutate({ action: "CLAIM", expectedVersion: booking.version })
          }
        >
          Claim booking responsibility
        </Button>
      )}
      {booking.canManage && !booking.cab && (
        <div className="cab-form">
          <h4>Report cab details</h4>
          <label>
            Number plate
            <input value={plate} onChange={(e) => setPlate(e.target.value)} />
          </label>
          <label>
            Vehicle model
            <input value={model} onChange={(e) => setModel(e.target.value)} />
          </label>
          <label>
            Provider / service
            <input
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </label>
          <Button
            type="button"
            disabled={
              !active ||
              busy ||
              !plate.trim() ||
              !model.trim() ||
              !provider.trim()
            }
            onClick={() => void confirmCab()}
          >
            Confirm cab booked
          </Button>
        </div>
      )}
      {canRequestTransfer && (
        <div className="cab-form">
          <h4>Transfer booking responsibility</h4>
          <label>
            Recipient
            <select
              value={transferRecipient}
              onChange={(e) => setTransferRecipient(e.target.value)}
              aria-label="Transfer recipient"
            >
              <option value="">Select a co-rider</option>
              {transferTargets.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            emphasis="outline"
            disabled={!active || busy || !transferRecipient}
            onClick={() =>
              void mutate(
                {
                  action: "REQUEST_TRANSFER",
                  expectedVersion: booking.version,
                  recipientId: transferRecipient,
                  handoverConfirmed: true,
                },
                () => setTransferRecipient(""),
              )
            }
          >
            Request transfer
          </Button>
        </div>
      )}
      {booking.canAcceptTransfer && booking.transfer && (
        <Button
          type="button"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() =>
            void mutate({
              action: "ACCEPT_TRANSFER",
              expectedVersion: booking.version,
              transferId: booking.transfer!.id,
              responsibilityAccepted: true,
            })
          }
        >
          Accept booking transfer
        </Button>
      )}
      {canDeclineTransfer && booking.transfer && (
        <Button
          type="button"
          intent="danger"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() =>
            void mutate({
              action: "DECLINE_TRANSFER",
              expectedVersion: booking.version,
              transferId: booking.transfer!.id,
            })
          }
        >
          Decline transfer
        </Button>
      )}
      {canCancelTransfer && booking.transfer && (
        <Button
          type="button"
          emphasis="ghost"
          disabled={!active || busy}
          onClick={() =>
            void mutate({
              action: "CANCEL_TRANSFER",
              expectedVersion: booking.version,
              transferId: booking.transfer!.id,
            })
          }
        >
          Cancel transfer request
        </Button>
      )}
      {booking.canManage && (
        <Button
          type="button"
          intent="danger"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() => setReleaseOpen(true)}
        >
          Release booking responsibility
        </Button>
      )}
      <ConfirmDialog
        open={releaseOpen}
        onClose={() => setReleaseOpen(false)}
        busy={busy}
        title="Release booking responsibility?"
        description="Confirm whether an external cab was already booked. Other riders cannot undo this."
        confirmLabel="Release"
        cancelLabel="Keep responsibility"
        message=""
        onConfirm={() =>
          void mutate(
            {
              action: "RELEASE",
              expectedVersion: booking.version,
              resolution:
                booking.status === "CAB_CONFIRMED" ? "CANCELLED" : "NOT_BOOKED",
              reason:
                releaseReason.trim() || "Releasing booking responsibility",
              confirmed: true,
            },
            () => setReleaseOpen(false),
          )
        }
      >
        <label>
          Reason (required for records)
          <textarea
            value={releaseReason}
            onChange={(e) => setReleaseReason(e.target.value)}
            maxLength={300}
          />
        </label>
      </ConfirmDialog>
    </section>
  );
}
