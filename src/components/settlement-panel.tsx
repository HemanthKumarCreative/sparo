"use client";
import { SettlementSkeleton } from "./screen-skeletons"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { SettlementView } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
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
  session: RiderSession;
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
  const [loading, setLoading] = useState(true);
  const [writing, setWriting] = useState(false);
  const [readError, setReadError] = useState("");
  const busy = loading || writing;
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current) return;
    const controller = new AbortController();
    read.current = controller;
    setLoading(true);
    setReadError("");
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
      setView(null);
      setCanCreateObligations(false);
      setRevisionId(undefined);
      if (error instanceof ApiError && error.code === "NOT_FOUND") return;
      fail(error);
      setReadError(errorText(error));
    } finally {
      if (read.current === controller) {
        read.current = null;
        setLoading(false);
      }
    }
  }, [active, state, api, poolId, fail]);
  useEffect(() => {
    void load();
    return () => {
      read.current?.abort();
      read.current = null;
    };
  }, [load, poolId, version]);
  const mutate = async (body: unknown) => {
    if (write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setWriting(true);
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
        setWriting(false);
      }
    }
  };
  const payWithUpi = async (obligationId: string) => {
    if (write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setWriting(true);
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
        setWriting(false);
      }
    }
  };
  if (!view && !message && !readError && !canCreateObligations) {
    return loading && active ? <SettlementSkeleton /> : null;
  }
  const obligations = view?.obligations ?? [];
  const statusLabel = (status: string) =>
    status.replaceAll("_", " ").toLowerCase();
  return (
    <section
      aria-label="UPI settlement"
      className="overview-section settlement-panel"
    >
      <header className="overview-section-head">
        <div className="overview-section-copy">
          <h3>Settle up</h3>
          <p className="overview-section-meta">
            UPI attestations between riders — not bank verification.
          </p>
        </div>
      </header>
      {readError && (
        <>
          <Status error>{readError}</Status>
          <Button type="button" emphasis="outline" disabled={busy || !active || state !== "ready"} onClick={() => void load()}>
            Retry settlement
          </Button>
        </>
      )}
      {message && !disputeId ? <Status error>{message}</Status> : null}
      {view && !view.allConfirmed && !canCreateObligations && !obligations.length && (
        <p className="field-help">No reimbursements to review yet.</p>
      )}
      {view?.allConfirmed ? (
        <Status>All reimbursements are confirmed.</Status>
      ) : null}
      {canCreateObligations && revisionId && obligations.length === 0 ? (
        <div className="settlement-open">
          <p className="field-help">
            Final fare is acknowledged. Open payment rows so each rider can
            settle their share.
          </p>
          <Button
            type="button"
            disabled={busy}
            onClick={() =>
              void mutate({ action: "CREATE_OBLIGATIONS", revisionId })
            }
          >
            Open payment obligations
          </Button>
        </div>
      ) : null}
      {obligations.length > 0 ? (
        <ul className="settlement-list">
          {obligations.map((item) => (
            <li className="settlement-card" key={item.id}>
              <div className="settlement-card-copy">
                <strong>
                  {item.payerName}
                  <span aria-hidden="true"> → </span>
                  {item.payeeName}
                </strong>
                <p className="settlement-amount">
                  {describeUpiAmount(item.amountPaise)}
                </p>
                <p className="settlement-meta">
                  {statusLabel(item.status)}
                  {item.kind ? ` · ${item.kind.toLowerCase()}` : ""}
                </p>
              </div>
              <div className="settlement-actions">
                {item.canMarkSent ? (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutate({
                        action: "MARK_SENT",
                        obligationId: item.id,
                      })
                    }
                  >
                    I sent this
                  </Button>
                ) : null}
                {item.canMarkSent && item.payeeVpa ? (
                  <Button
                    type="button"
                    emphasis="outline"
                    disabled={busy}
                    onClick={() => void payWithUpi(item.id)}
                  >
                    Open UPI (₹{formatInrFromPaise(item.amountPaise)})
                  </Button>
                ) : null}
                {item.canConfirm ? (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutate({ action: "CONFIRM", obligationId: item.id })
                    }
                  >
                    I received this
                  </Button>
                ) : null}
                {item.canDispute ? (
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
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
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
