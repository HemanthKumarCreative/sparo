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
  bookerId,
  session,
  active,
  onChanged,
}: {
  poolId: string;
  version: number;
  routeVersion: number;
  riders: MemberPool["riders"];
  bookerId: string | null;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  onChanged: () => Promise<void>;
}) {
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const { api, fail, state, profile } = session;
  const actorId = profile?.id ?? "";
  const isBooker = !!bookerId && bookerId === actorId;
  const [ledger, setLedger] = useState<FareLedgerView | null>(null);
  const [totalRupees, setTotalRupees] = useState("");
  const [quoteType, setQuoteType] = useState<"ESTIMATE" | "FINAL">("ESTIMATE");
  const [charges, setCharges] = useState<ChargeDraft[]>([]);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [receiptLabel, setReceiptLabel] = useState("");
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const write = useRef<AbortController | null>(null)
  const reload = useCallback(() => {
    if (state !== "ready") return
    const controller = new AbortController()
    setLoading(true)
    setMessage("")
    setMessageError(false)
    void (async () => {
      try {
        const view = await api.poolFares(poolId, controller.signal)
        if (controller.signal.aborted) return
        setLedger(view)
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.code === "NOT_FOUND") {
          setLedger(null)
          setMessageError(true)
          setMessage("Fare is not available for this ride yet.")
          return
        }
        fail(error)
        setLedger(null)
        setMessageError(true)
        setMessage(errorText(error))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
  }, [state, api, poolId, fail])
  useEffect(() => {
    if (state !== "ready") return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setMessage("")
    setMessageError(false)
    void (async () => {
      try {
        const view = await api.poolFares(poolId, controller.signal)
        if (cancelled || controller.signal.aborted) return
        setLedger(view)
      } catch (error) {
        if (cancelled || controller.signal.aborted) return
        if (error instanceof ApiError && error.code === "NOT_FOUND") {
          setLedger(null)
          setMessageError(true)
          setMessage("Fare is not available for this ride yet.")
          return
        }
        fail(error)
        setLedger(null)
        setMessageError(true)
        setMessage(errorText(error))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [state, api, poolId, version, fail])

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
    // Do not gate on `active` (30s freshness) — filling the form often takes longer.
    // Pool version conflict still protects against stale writes.
    if (write.current || state !== "ready" || !ledger?.canSubmitRevision) return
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
      await onChanged()
      reload()
    } catch (error) {
      if (controller.signal.aborted) return
      fail(error)
      setMessageError(true)
      setMessage(errorText(error))
    } finally {
      if (write.current === controller) {
        write.current = null
        setBusy(false)
      }
    }
  }
  const decide = async (
    action: "ACKNOWLEDGE" | "DISPUTE",
    revisionId: string,
  ) => {
    if (write.current || !ledger) return
    const note = action === "DISPUTE" ? disputeNote.trim() : undefined
    if (action === "DISPUTE" && !note) return
    const controller = new AbortController()
    write.current = controller
    setBusy(true)
    setMessage("")
    setMessageError(false)
    try {
      await api.fareDecision(
        poolId,
        action === "ACKNOWLEDGE"
          ? { action: "ACKNOWLEDGE", revisionId }
          : { action: "DISPUTE", revisionId, note },
        createId(),
        controller.signal,
      )
      if (controller.signal.aborted) return
      if (action === "DISPUTE") setDisputeId(null)
      await onChanged()
      reload()
    } catch (error) {
      if (controller.signal.aborted) return
      fail(error)
      setMessageError(true)
      setMessage(errorText(error))
    } finally {
      if (write.current === controller) {
        write.current = null
        setBusy(false)
      }
    }
  }
  const latest = ledger?.revisions[0]
  const handleSubmit = () => {
    if (!totalRupees.trim()) {
      setMessageError(true)
      setMessage("Enter the all-in cab fare in rupees.")
      return
    }
    try {
      parseRupees(totalRupees.trim())
    } catch {
      setMessageError(true)
      setMessage("Enter rupees with at most two decimal places (example 450 or 450.50).")
      return
    }
    void submit()
  }

  const farePreview = (() => {
    if (!totalRupees.trim()) return null
    try {
      const totalPaise = parseRupees(totalRupees.trim())
      const parties = riders.map((rider) => ({
        id: rider.riderId,
        soloDistanceM: rider.soloDistanceM,
        // Split contract caps passengers at 2 per party.
        passengers: Math.min(2, Math.max(1, rider.seatsNeeded)) as 1 | 2,
      }))
      const previewCharges = charges
        .filter((c) => c.amountRupees.trim() && c.includedInTotal)
        .map((c, index) => ({
          id: `preview-${index}`,
          amountPaise: parseRupees(c.amountRupees.trim()),
          eligible: riders.map((rider) => ({
            id: rider.riderId,
            passengers: Math.min(2, Math.max(1, rider.seatsNeeded)) as 1 | 2,
          })),
        }))
      const rows = splitFare({
        totalPaise,
        parties,
        charges: previewCharges,
      })
      const groupSavePaise = rows.reduce(
        (sum, row) => sum + (totalPaise - row.totalPaise),
        0,
      )
      return { totalPaise, rows, groupSavePaise }
    } catch {
      return null
    }
  })()
  const canSubmitFare =
    state === "ready" &&
    !!ledger?.canSubmitRevision &&
    !!totalRupees.trim() &&
    !busy

  if (loading && !ledger) {
    return <Status>Loading fare details…</Status>
  }
  if (!ledger) {
    return (
      <section aria-label="Fare" className="fare-panel">
        <Status error={messageError}>
          {message || "Could not load fare details."}
        </Status>
        <Button
          type="button"
          emphasis="outline"
          disabled={state !== "ready" || busy}
          onClick={() => reload()}
        >
          Retry
        </Button>
      </section>
    )
  }

  const quoteLabel =
    latest?.quoteType === "FINAL" ? "Final" : latest ? "Estimate" : null
  const statusLabel = latest?.status
    ? latest.status.replaceAll("_", " ").toLowerCase()
    : null
  const pendingJoinerAcks =
    !!latest &&
    latest.status === "PENDING" &&
    latest.allocations.some(
      (row) => row.riderId !== bookerId && row.decision === null,
    )
  const bookerName =
    latest?.allocations.find((row) => row.riderId === bookerId)?.displayName ??
    "the booking lead"
  const submittedGroupSavePaise = latest
    ? latest.allocations.reduce(
        (sum, row) => sum + (latest.totalFarePaise - row.totalSharePaise),
        0,
      )
    : 0
  return (
    <section aria-label="Fare" className="fare-panel">
      {message ? <Status error={messageError}>{message}</Status> : null}

      {latest ? (
        <section className="fare-current" aria-labelledby="fare-current-heading">
          <header className="fare-section-head">
            <div>
              <h3 id="fare-current-heading">Current fare</h3>
              <p className="fare-section-meta">
                Revision {latest.revision}
                {quoteLabel ? ` · ${quoteLabel}` : ""}
              </p>
            </div>
            {statusLabel ? (
              <span className="fare-status-badge">{statusLabel}</span>
            ) : null}
          </header>

          {isBooker && pendingJoinerAcks ? (
            <Status>
              You submitted this fare. Waiting for co-riders to acknowledge
              after confirming with the driver.
            </Status>
          ) : null}
          {!isBooker && latest.status === "PENDING" && !ledger?.canAcknowledge ? (
            <Status>Waiting for other riders to finish reviewing this fare.</Status>
          ) : null}
          {latest.status === "ACKNOWLEDGED" ? (
            <Status>
              {riders.length === 1
                ? "Fare recorded for this ride."
                : "Everyone has acknowledged this fare."}
            </Status>
          ) : null}

          <div className="fare-summary" aria-label="Fare summary">
            <p className="fare-total">
              <span>Total cab fare</span>
              <strong>{formatInrFromPaise(latest.totalFarePaise)}</strong>
            </p>
            {submittedGroupSavePaise > 0 ? (
              <p className="fare-total fare-total--save">
                <span>Group savings vs full cab each</span>
                <strong>{formatInrFromPaise(submittedGroupSavePaise)}</strong>
              </p>
            ) : null}
          </div>

          {latest.materialIncrease && latest.priorTotalPaise !== null ? (
            <Status error>
              Higher than the prior acknowledged{" "}
              {formatInrFromPaise(latest.priorTotalPaise)}.
            </Status>
          ) : null}

          {latest.charges.length > 0 ? (
            <div className="fare-block">
              <h4>Charges</h4>
              <ul className="fare-allocations">
                {latest.charges.map((charge) => (
                  <li key={charge.id}>
                    <span>
                      {charge.kind}
                      {charge.reason ? ` · ${charge.reason}` : ""}
                      <small>
                        {charge.includedInTotal
                          ? "Included in total"
                          : "Outside total"}
                      </small>
                    </span>
                    <strong>{formatInrFromPaise(charge.amountPaise)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="fare-block">
            <h4>Shares &amp; savings per person</h4>
            <ul className="fare-allocations">
              {latest.allocations.map((row) => {
                const savePaise =
                  latest.totalFarePaise - row.totalSharePaise
                const mine = row.riderId === actorId
                return (
                  <li key={row.riderId}>
                    <span>
                      {mine ? "You" : row.displayName}
                      {row.decision ? (
                        <small>
                          {row.decision.replaceAll("_", " ").toLowerCase()}
                        </small>
                      ) : row.riderId === bookerId ? (
                        <small>submitted</small>
                      ) : (
                        <small>awaiting review</small>
                      )}
                      {savePaise > 0 ? (
                        <small>
                          Saves {formatInrFromPaise(savePaise)} vs this whole
                          cab
                        </small>
                      ) : null}
                    </span>
                    <strong>{formatInrFromPaise(row.totalSharePaise)}</strong>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="fare-actions">
            {latest.receiptId ? (
              <Button
                type="button"
                emphasis="outline"
                disabled={busy}
                onClick={() => void openReceipt(latest.receiptId!)}
              >
                View receipt
              </Button>
            ) : null}
            {ledger?.canAcknowledge && latest.status === "PENDING" ? (
              <Button
                type="button"
                disabled={busy}
                onClick={() => void decide("ACKNOWLEDGE", latest.id)}
              >
                Acknowledge fare
              </Button>
            ) : null}
            {ledger?.canDispute && latest.status === "PENDING" ? (
              <Button
                type="button"
                emphasis="outline"
                intent="danger"
                disabled={busy}
                onClick={() => {
                  setDisputeNote("")
                  setMessage("")
                  setDisputeId(latest.id)
                }}
              >
                Dispute fare
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {ledger?.canSubmitRevision ? (
        <section className="fare-submit" aria-labelledby="fare-submit-heading">
          <header className="fare-section-head">
            <div>
              <h3 id="fare-submit-heading">
                {latest ? "Submit a revision" : "Submit the fare"}
              </h3>
              <p className="fare-section-meta">
                Enter the agreed all-in cab quote after discussing with the
                driver. Shares use solo-route distances and passenger counts.
                You are marked acknowledged automatically; co-riders confirm
                next.
              </p>
            </div>
          </header>

          <div className="fare-submit-fields">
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
                aria-describedby="fare-quote-help"
              >
                <option value="ESTIMATE">Estimate</option>
                <option value="FINAL">Final</option>
              </select>
            </label>
          </div>
          <p id="fare-quote-help" className="field-help">
            Estimate for discussion now. Final when everyone is ready to settle
            over UPI.
          </p>

          {farePreview ? (
            <div
              className="fare-block fare-preview"
              aria-label="Fare split preview"
            >
              <h4>Split preview</h4>
              <div className="fare-summary">
                <p className="fare-total">
                  <span>Total cab fare</span>
                  <strong>
                    {formatInrFromPaise(farePreview.totalPaise)}
                  </strong>
                </p>
                {farePreview.groupSavePaise > 0 ? (
                  <p className="fare-total fare-total--save">
                    <span>Group savings vs full cab each</span>
                    <strong>
                      {formatInrFromPaise(farePreview.groupSavePaise)}
                    </strong>
                  </p>
                ) : null}
              </div>
              <ul className="fare-allocations">
                {farePreview.rows.map((row, index) => {
                  const mine = row.id === actorId
                  const savePaise = farePreview.totalPaise - row.totalPaise
                  const label = mine
                    ? "You"
                    : `Co-rider ${riders.findIndex((r) => r.riderId === row.id) + 1 || index + 1}`
                  return (
                    <li key={row.id}>
                      <span>
                        {label}
                        {savePaise > 0 ? (
                          <small>
                            Saves {formatInrFromPaise(savePaise)} vs this
                            whole cab
                          </small>
                        ) : null}
                      </span>
                      <strong>{formatInrFromPaise(row.totalPaise)}</strong>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : totalRupees.trim() ? (
            <p className="field-help">
              Enter a valid rupee amount (up to 2 decimals) to preview shares
              and savings.
            </p>
          ) : (
            <p className="field-help">
              Enter the cab fare to preview each person’s share and savings.
            </p>
          )}

          <div className="charge-list">
            <div className="charge-list-head">
              <h4>Optional charges</h4>
              <Button
                type="button"
                emphasis="ghost"
                disabled={busy || charges.length >= 10}
                onClick={() => setCharges((rows) => [...rows, emptyCharge()])}
              >
                Add charge
              </Button>
            </div>
            {charges.length === 0 ? (
              <p className="field-help">
                Tolls, parking, or waiting can be listed separately.
              </p>
            ) : null}
            {charges.map((charge, index) => (
              <div className="fare-charge-card" key={`charge-${index}`}>
                <label className="field">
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
                <label className="field">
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
                <label className="field">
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
                  Remove
                </Button>
              </div>
            ))}
          </div>

          <FormField
            id="fare-receipt"
            label="Receipt (optional)"
            hint="JPEG, PNG or PDF up to 5 MB."
          >
            <input
              id="fare-receipt"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              disabled={busy || state !== "ready"}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null
                event.target.value = ""
                void uploadReceipt(file)
              }}
            />
          </FormField>
          {receiptLabel ? (
            <div className="fare-receipt-row">
              <p className="field-help">Attached: {receiptLabel}</p>
              <Button
                type="button"
                emphasis="ghost"
                onClick={() => {
                  setReceiptId(null)
                  setReceiptLabel("")
                }}
              >
                Clear
              </Button>
            </div>
          ) : null}

          {!active ? (
            <Status>
              Ride view is a bit old. You can still submit — if it fails, tap
              refresh and try once more.
            </Status>
          ) : null}
          <Button
            type="button"
            disabled={!canSubmitFare}
            onClick={handleSubmit}
          >
            {latest ? "Submit revision" : "Submit fare"}
          </Button>
        </section>
      ) : null}

      {!latest && !ledger?.canSubmitRevision && ledger ? (
        <p className="field-help fare-waiting-hint">
          Waiting for {bookerName} to enter the cab quote. Co-riders will
          acknowledge it here after confirming with the driver.
        </p>
      ) : null}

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
  )
}
