"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { FareLedgerView, MemberPool } from "@costride/shared";
import { defaultPolicy, parseRupees } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { formatInrFromPaise } from "../lib/upi";
import { Button, ConfirmDialog, FormField, Status } from "./ui";

type ChargeDraft = {
  kind: string;
  amountRupees: string;
  includedInTotal: boolean;
  reason: string;
};

const emptyCharge = (): ChargeDraft => ({
  kind: "TOLL",
  amountRupees: "",
  includedInTotal: true,
  reason: "",
});

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Could not read file"));
        return;
      }
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error("Read failed"));
    reader.readAsDataURL(file);
  });

export function FarePanel({
  poolId,
  version,
  routeVersion,
  riders,
  session,
  active,
  onChanged,
}: {
  poolId: string;
  version: number;
  routeVersion: number;
  riders: MemberPool["riders"];
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  onChanged: () => Promise<void>;
}) {
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const { api, fail, state } = session;
  const [ledger, setLedger] = useState<FareLedgerView | null>(null);
  const [totalRupees, setTotalRupees] = useState("");
  const [quoteType, setQuoteType] = useState<"ESTIMATE" | "FINAL">("ESTIMATE");
  const [charges, setCharges] = useState<ChargeDraft[]>([]);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [receiptLabel, setReceiptLabel] = useState("");
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current) return;
    const controller = new AbortController();
    read.current = controller;
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const view = await api.poolFares(poolId, controller.signal);
      if (controller.signal.aborted) return;
      setLedger(view);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.code === "NOT_FOUND") {
        setLedger(null);
        return;
      }
      fail(error);
      setLedger(null);
      setMessageError(true);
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

  const uploadReceipt = async (file: File | null) => {
    if (!file || state !== "ready") return;
    if (file.size > defaultPolicy.receiptMaxBytes) {
      setMessageError(true);
      setMessage(
        `Receipt must be under ${Math.round(defaultPolicy.receiptMaxBytes / (1024 * 1024))} MB.`,
      );
      return;
    }
    const allowed = ["image/jpeg", "image/png", "application/pdf"] as const;
    if (!allowed.includes(file.type as (typeof allowed)[number])) {
      setMessageError(true);
      setMessage("Upload a JPEG, PNG, or PDF receipt.");
      return;
    }
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const contentBase64 = await fileToBase64(file);
      const receipt = await api.uploadReceipt(poolId, {
        contentBase64,
        contentType: file.type as (typeof allowed)[number],
      });
      setReceiptId(receipt.id);
      setReceiptLabel(
        `${file.name || "Receipt"} · ${Math.round(receipt.byteSize / 1024)} KB`,
      );
      setMessage("Receipt uploaded. Attach it when you submit the fare.");
    } catch (error) {
      fail(error);
      setMessageError(true);
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const openReceipt = async (id: string) => {
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const file = await api.downloadReceipt(poolId, id);
      const url = URL.createObjectURL(file.blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      fail(error);
      setMessageError(true);
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (write.current || !ledger?.canSubmitRevision) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      const totalFarePaise = parseRupees(totalRupees);
      const participants = riders.map((rider) => ({
        id: rider.riderId,
        passengers: rider.seatsNeeded,
      }));
      const chargePayload = charges
        .filter((c) => c.amountRupees.trim())
        .map((c) => ({
          kind: c.kind.trim() || "OTHER",
          amountPaise: parseRupees(c.amountRupees),
          includedInTotal: c.includedInTotal,
          eligibleParticipants: participants,
          ...(c.reason.trim() ? { reason: c.reason.trim() } : {}),
        }));
      await api.createFareRevision(
        poolId,
        {
          expectedVersion: ledger.version,
          routeVersion,
          quoteType,
          totalFarePaise,
          charges: chargePayload,
          ...(receiptId ? { receiptId } : {}),
        },
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setTotalRupees("");
      setCharges([]);
      setReceiptId(null);
      setReceiptLabel("");
      await onChanged();
      await load();
    } catch (error) {
      if (controller.signal.aborted) return;
      fail(error);
      setMessageError(true);
      setMessage(errorText(error));
    } finally {
      if (write.current === controller) {
        write.current = null;
        setBusy(false);
      }
    }
  };
  const decide = async (
    action: "ACKNOWLEDGE" | "DISPUTE",
    revisionId: string,
  ) => {
    if (write.current || !ledger) return;
    const note = action === "DISPUTE" ? disputeNote.trim() : undefined;
    if (action === "DISPUTE" && !note) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    setMessageError(false);
    try {
      await api.fareDecision(
        poolId,
        action === "ACKNOWLEDGE"
          ? { action: "ACKNOWLEDGE", revisionId }
          : { action: "DISPUTE", revisionId, note },
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (action === "DISPUTE") setDisputeId(null);
      await onChanged();
      await load();
    } catch (error) {
      if (controller.signal.aborted) return;
      fail(error);
      setMessageError(true);
      setMessage(errorText(error));
    } finally {
      if (write.current === controller) {
        write.current = null;
        setBusy(false);
      }
    }
  };
  const latest = ledger?.revisions[0];
  if (!ledger && !message) return null;
  return (
    <section aria-label="Fare ledger" className="fare-panel">
      <h2>Fare ledger (INR)</h2>
      <p className="field-help">
        Enter the booker&apos;s agreed cab quote. Optional tolls or extras can
        be listed as charges. Shares use immutable solo-route distances and
        passenger counts, not map pricing.
      </p>
      {message && <Status error={messageError}>{message}</Status>}
      {latest && (
        <div className="match-card">
          <h3>
            Revision {latest.revision} · {latest.quoteType} · {latest.status}
          </h3>
          <p className="fare-total">
            <span>Total cab fare</span>
            {formatInrFromPaise(latest.totalFarePaise)}
          </p>
          {latest.charges.length > 0 && (
            <ul className="fare-allocations">
              {latest.charges.map((charge) => (
                <li key={charge.id}>
                  <span>
                    {charge.kind}
                    {charge.reason ? ` · ${charge.reason}` : ""}
                    <small>
                      {charge.includedInTotal
                        ? "included in total"
                        : "added outside total"}
                    </small>
                  </span>
                  <strong>{formatInrFromPaise(charge.amountPaise)}</strong>
                </li>
              ))}
            </ul>
          )}
          {latest.receiptId && (
            <Button
              type="button"
              emphasis="outline"
              disabled={busy}
              onClick={() => void openReceipt(latest.receiptId!)}
            >
              View attached receipt
            </Button>
          )}
          {latest.materialIncrease && latest.priorTotalPaise !== null && (
            <Status error>
              Higher than the prior acknowledged{" "}
              {formatInrFromPaise(latest.priorTotalPaise)} total.
            </Status>
          )}
          <ul className="fare-allocations">
            {latest.allocations.map((row) => (
              <li key={row.riderId}>
                <span>
                  {row.displayName}
                  <small>
                    {row.decision?.replaceAll("_", " ").toLowerCase()}
                  </small>
                </span>
                <strong>{formatInrFromPaise(row.totalSharePaise)}</strong>
              </li>
            ))}
          </ul>
          {ledger.canAcknowledge && latest.status === "PENDING" && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => void decide("ACKNOWLEDGE", latest.id)}
            >
              Acknowledge fare
            </Button>
          )}
          {ledger.canDispute && latest.status === "PENDING" && (
            <Button
              type="button"
              emphasis="outline"
              intent="danger"
              disabled={busy}
              onClick={() => {
                setDisputeNote("");
                setMessage("");
                setDisputeId(latest.id);
              }}
            >
              Dispute fare
            </Button>
          )}
        </div>
      )}
      {ledger?.canSubmitRevision && (
        <div className="trip-details-fields">
          <label className="field">
            All-in cab fare (₹)
            <input
              inputMode="decimal"
              value={totalRupees}
              onChange={(event) => setTotalRupees(event.target.value)}
              aria-label="All-in cab fare in rupees"
            />
          </label>
          <label className="field">
            Quote type
            <select
              value={quoteType}
              onChange={(event) =>
                setQuoteType(event.target.value as "ESTIMATE" | "FINAL")
              }
              aria-label="Fare quote type"
            >
              <option value="ESTIMATE">Estimate</option>
              <option value="FINAL">Final</option>
            </select>
          </label>
          <div className="charge-list">
            <h4>Optional charges</h4>
            {charges.map((charge, index) => (
              <div className="cab-form" key={`charge-${index}`}>
                <label>
                  Kind
                  <select
                    value={charge.kind}
                    onChange={(event) =>
                      setCharges((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? { ...row, kind: event.target.value }
                            : row,
                        ),
                      )
                    }
                  >
                    <option value="TOLL">Toll</option>
                    <option value="PARKING">Parking</option>
                    <option value="WAITING">Waiting</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                <label>
                  Amount (₹)
                  <input
                    inputMode="decimal"
                    value={charge.amountRupees}
                    onChange={(event) =>
                      setCharges((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? { ...row, amountRupees: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Reason
                  <input
                    value={charge.reason}
                    maxLength={300}
                    onChange={(event) =>
                      setCharges((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? { ...row, reason: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <label className="radio-option">
                  <input
                    type="checkbox"
                    checked={charge.includedInTotal}
                    onChange={(event) =>
                      setCharges((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? {
                                ...row,
                                includedInTotal: event.target.checked,
                              }
                            : row,
                        ),
                      )
                    }
                  />
                  <span>Included in the total above</span>
                </label>
                <Button
                  type="button"
                  emphasis="ghost"
                  onClick={() =>
                    setCharges((rows) => rows.filter((_, i) => i !== index))
                  }
                >
                  Remove charge
                </Button>
              </div>
            ))}
            <Button
              type="button"
              emphasis="outline"
              disabled={busy || charges.length >= 10}
              onClick={() => setCharges((rows) => [...rows, emptyCharge()])}
            >
              Add charge
            </Button>
          </div>
          <FormField
            id="fare-receipt"
            label="Receipt (optional)"
            hint="JPEG, PNG or PDF up to 5 MB. Uploaded before submitting the fare."
          >
            <input
              id="fare-receipt"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              disabled={busy || state !== "ready"}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = "";
                void uploadReceipt(file);
              }}
            />
          </FormField>
          {receiptLabel && (
            <div className="action-row">
              <p className="field-help">Attached: {receiptLabel}</p>
              <Button
                type="button"
                emphasis="ghost"
                onClick={() => {
                  setReceiptId(null);
                  setReceiptLabel("");
                }}
              >
                Clear receipt
              </Button>
            </div>
          )}
          <Button
            type="button"
            disabled={busy || !totalRupees}
            onClick={() => void submit()}
          >
            Submit fare revision
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={!!disputeId}
        onClose={() => setDisputeId(null)}
        onConfirm={() => disputeId && void decide("DISPUTE", disputeId)}
        busy={busy}
        confirmDisabled={!disputeNote.trim()}
        message={message}
        title="Dispute this fare?"
        description="Explain the concern so it can be reviewed with your co-riders."
        confirmLabel="Submit fare dispute"
        cancelLabel="Keep reviewing"
      >
        <FormField
          id="fare-dispute-note"
          label="Your concern"
          hint="Up to 300 characters."
        >
          <textarea
            id="fare-dispute-note"
            aria-describedby="fare-dispute-note-help"
            value={disputeNote}
            maxLength={300}
            onChange={(event) => setDisputeNote(event.target.value)}
            disabled={busy}
          />
        </FormField>
      </ConfirmDialog>
    </section>
  );
}
