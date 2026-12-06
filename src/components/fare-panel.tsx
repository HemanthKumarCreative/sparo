"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FareLedgerView } from "@costride/shared";
import { parseRupees } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { formatInrFromPaise } from "../lib/upi";
import { Button, ConfirmDialog, FormField, Status } from "./ui";

export function FarePanel({
  poolId,
  version,
  routeVersion,
  session,
  active,
  onChanged,
}: {
  poolId: string;
  version: number;
  routeVersion: number;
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
  const submit = async () => {
    if (write.current || !ledger?.canSubmitRevision) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const totalFarePaise = parseRupees(totalRupees);
      await api.createFareRevision(
        poolId,
        {
          expectedVersion: ledger.version,
          routeVersion,
          quoteType,
          totalFarePaise,
          charges: [],
        },
        crypto.randomUUID(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setTotalRupees("");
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
    try {
      await api.fareDecision(
        poolId,
        action === "ACKNOWLEDGE"
          ? { action: "ACKNOWLEDGE", revisionId }
          : { action: "DISPUTE", revisionId, note },
        crypto.randomUUID(),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (action === "DISPUTE") setDisputeId(null);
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
  const latest = ledger?.revisions[0];
  if (!ledger && !message) return null;
  return (
    <section aria-label="Fare ledger" className="fare-panel">
      <h2>Fare ledger (INR)</h2>
      <p className="field-help">
        Enter the booker&apos;s agreed cab quote. Shares use immutable
        solo-route distances and passenger counts, not map pricing.
      </p>
      {message && <Status error>{message}</Status>}
      {latest && (
        <div className="match-card">
          <h3>
            Revision {latest.revision} · {latest.quoteType} · {latest.status}
          </h3>
          <p className="fare-total">
            <span>Total cab fare</span>
            {formatInrFromPaise(latest.totalFarePaise)}
          </p>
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
