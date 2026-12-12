"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { SettlementView } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import {
  copyText,
  describeUpiAmount,
  formatInrFromPaise,
  openUpiLink,
} from "../lib/upi";
import { Button, ConfirmDialog, FormField, Status } from "./ui";

export function SettlementPanel({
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
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const [revisionId, setRevisionId] = useState<string | undefined>();
  const [canCreateObligations, setCanCreateObligations] = useState(false);
  const { api, fail, state } = session;
  const [view, setView] = useState<SettlementView | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current) return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const [data, fares] = await Promise.all([
        api.poolPayments(poolId, controller.signal),
        api.poolFares(poolId, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setView(data);
      const latest = fares.revisions.find(
        (row) => row.status === "ACKNOWLEDGED" && row.quoteType === "FINAL",
      );
      setRevisionId(latest?.id);
      setCanCreateObligations(fares.canCreateObligations);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        setView(null);
        return;
      }
      fail(error);
      setView(null);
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
  const mutate = async (body: unknown) => {
    if (write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      await api.updatePayment(
        poolId,
        body,
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setDisputeId(null);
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
  const payWithUpi = async (obligationId: string) => {
    if (write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const payload = await api.paymentUpiPayload(
        poolId,
        obligationId,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      try {
        openUpiLink(payload.uri);
      } catch {
        await copyText(payload.uri);
        setMessage("UPI app unavailable. Payment link copied.");
      }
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
  if (!view && !message && !canCreateObligations) return null;
  return (
    <section aria-label="UPI settlement" className="settlement-panel">
      <h2>UPI settlement</h2>
      <p className="field-help">
        INR only. Marking sent or confirming receipt is a participant
        attestation, not bank verification.
      </p>
      {message && <Status error>{message}</Status>}
      {view?.allConfirmed && <Status>All reimbursements are confirmed.</Status>}
      {canCreateObligations && revisionId && !view?.obligations.length && (
        <Button
          type="button"
          disabled={busy}
          onClick={() =>
            void mutate({ action: "CREATE_OBLIGATIONS", revisionId })
          }
        >
          Open payment obligations
        </Button>
      )}
      <ul className="request-list">
        {view?.obligations.map((item) => (
          <li className="match-card" key={item.id}>
            <h3>
              {item.payerName} → {item.payeeName}
            </h3>
            <p>
              {describeUpiAmount(item.amountPaise)} · {item.status} ·{" "}
              {item.kind}
            </p>
            {item.canMarkSent && (
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void mutate({ action: "MARK_SENT", obligationId: item.id })
                }
              >
                I sent this UPI payment
              </Button>
            )}
            {item.canMarkSent && item.payeeVpa && (
              <Button
                type="button"
                emphasis="outline"
                disabled={busy}
                onClick={() => void payWithUpi(item.id)}
              >
                Open UPI link ({formatInrFromPaise(item.amountPaise)})
              </Button>
            )}
            {item.canConfirm && (
              <Button
                type="button"
                disabled={busy}
                onClick={() =>
                  void mutate({ action: "CONFIRM", obligationId: item.id })
                }
              >
                I received this payment
              </Button>
            )}
            {item.canDispute && (
              <Button
                type="button"
                intent="danger"
                emphasis="outline"
                disabled={busy}
                onClick={() => {
                  setDisputeNote("");
                  setMessage("");
                  setDisputeId(item.id);
                }}
              >
                Dispute
              </Button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!disputeId}
        onClose={() => setDisputeId(null)}
        onConfirm={() =>
          void mutate({
            action: "DISPUTE",
            obligationId: disputeId,
            note: disputeNote.trim(),
          })
        }
        busy={busy}
        confirmDisabled={!disputeNote.trim()}
        message={message}
        title="Report a payment issue"
        description="Describe what needs to be resolved. Your note stays with this payment."
        confirmLabel="Submit payment dispute"
        cancelLabel="Keep reviewing"
      >
        <FormField
          id="payment-dispute-note"
          label="Payment issue"
          hint="Up to 300 characters."
        >
          <textarea
            id="payment-dispute-note"
            aria-describedby="payment-dispute-note-help"
            value={disputeNote}
            maxLength={300}
            disabled={busy}
            onChange={(event) => setDisputeNote(event.target.value)}
          />
        </FormField>
      </ConfirmDialog>
    </section>
  );
}
