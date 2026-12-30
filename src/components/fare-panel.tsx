"use client";
import { FareSkeleton } from "./screen-skeletons"
import { riderLabel } from "../lib/rider-label"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FareLedgerView, MemberPool } from "@costride/shared";
import { defaultPolicy, parseRupees, splitFare } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { formatInrFromPaise } from "../lib/upi";
import { Button, ConfirmDialog, FieldErrorSummary, focusFormErrors, FormField, Status } from "./ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Dialog } from "./ui/dialog";
import { Disclosure, EmptyState, Icon } from "./workspace-ui";

function amountError(amount: string) {
  try {
    parseRupees(amount.trim())
    return ""
  } catch {
    return "Enter a rupee amount with up to two decimal places, such as 450.50."
  }
}

const fareStatusChip = (status: string) => {
  if (status === "PENDING") return "Awaiting review"
  if (status === "ACKNOWLEDGED") return "Agreed"
  if (status === "DISPUTED") return "Disputed"
  return status.replaceAll("_", " ")
}

const decisionLabel = (decision: string | null, isLead: boolean) => {
  if (decision === "ACKNOWLEDGED") return "Agreed"
  if (decision === "DISPUTED") return "Disputed"
  if (isLead) return "Submitted"
  return "Pending"
}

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
  expectEntry = false,
}: {
  poolId: string;
  version: number;
  routeVersion: number;
  riders: MemberPool["riders"];
  bookerId: string | null;
  session: RiderSession;
  active: boolean;
  onChanged: () => Promise<void>;
  /** Likely first-time entry, used only to shape the loading state. */
  expectEntry?: boolean;
}) {
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const { api, fail, state, profile } = session;
  const actorId = profile?.id ?? "";
  const isBooker = !!bookerId && bookerId === actorId;
  const [ledger, setLedger] = useState<FareLedgerView | null>(null);
  const [checkAmounts, setCheckAmounts] = useState(false)
  const [totalRupees, setTotalRupees] = useState("");
  const [quoteType, setQuoteType] = useState<"ESTIMATE" | "FINAL">("ESTIMATE");
  const [charges, setCharges] = useState<ChargeDraft[]>([]);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [receiptLabel, setReceiptLabel] = useState("");
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [editorOpen, setEditorOpen] = useState(false)
  const write = useRef<AbortController | null>(null)
  const reviseOpenerRef = useRef<HTMLButtonElement | null>(null)
  const reviseDialogRef = useRef<HTMLDialogElement | null>(null)
  const reviseCancelRef = useRef<HTMLButtonElement | null>(null)
  const fareAmountRef = useRef<HTMLInputElement | null>(null)
  const reviseDialogId = useId()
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
      const totalFarePaise = parseRupees(totalRupees.trim());
      const participants = riders.map((rider) => ({
        id: rider.riderId,
        passengers: rider.seatsNeeded,
      }));
      const chargePayload = charges
        .filter((c) => c.amountRupees.trim())
        .map((c) => ({
          kind: c.kind.trim() || "OTHER",
          amountPaise: parseRupees(c.amountRupees.trim()),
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
      setEditorOpen(false)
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

  const handleOpenEditor = (latestFare: NonNullable<FareLedgerView["revisions"][0]>) => {
    setMessage("")
    setMessageError(false)
    setCheckAmounts(false)
    setTotalRupees(formatInrFromPaise(latestFare.totalFarePaise))
    setQuoteType(latestFare.quoteType)
    setCharges([])
    setReceiptId(null)
    setReceiptLabel("")
    setEditorOpen(true)
  }

  const handleCloseEditor = () => {
    if (busy) return
    setEditorOpen(false)
    setMessage("")
    setMessageError(false)
    requestAnimationFrame(() => {
      reviseOpenerRef.current?.focus()
    })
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
  const totalError = totalRupees.trim() ? amountError(totalRupees) : "Enter the full cab fare in rupees."
  const chargeErrors = charges.map(charge => charge.amountRupees.trim() && amountError(charge.amountRupees))
  const handleSubmit = () => {
    if (totalError || chargeErrors.some(Boolean)) {
      setCheckAmounts(true)
      setMessage("")
      const root = fareAmountRef.current?.closest<HTMLElement>(".fare-submit, .fare-revise-dialog")
      // An invalid extra charge may be inside a collapsed disclosure.
      if (chargeErrors.some(Boolean)) root?.querySelector("details")?.setAttribute("open", "")
      focusFormErrors(root ?? null)
      return
    }
    setCheckAmounts(false)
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
      return { totalPaise, rows }
    } catch {
      return null
    }
  })()
  const canSubmitFare =
    state === "ready" &&
    !!ledger?.canSubmitRevision &&
    !!totalRupees.trim() &&
    !busy
  const showReviseDialog =
    !!ledger?.canSubmitRevision && !!ledger.revisions[0] && editorOpen

  useEffect(() => {
    const dialog = reviseDialogRef.current
    if (!dialog || !showReviseDialog) return
    const previous = document.activeElement as HTMLElement | null
    dialog.showModal()
    requestAnimationFrame(() => {
      fareAmountRef.current?.focus()
      fareAmountRef.current?.select()
    })
    return () => {
      dialog.close()
      if (previous && document.contains(previous)) previous.focus()
      else reviseOpenerRef.current?.focus()
    }
  }, [showReviseDialog])

  if (loading && !ledger) {
    return <FareSkeleton entering={isBooker && expectEntry} riders={riders.length} />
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
  const pendingJoinerAcks =
    !!latest &&
    latest.status === "PENDING" &&
    latest.allocations.some(
      (row) => row.riderId !== bookerId && row.decision === null,
    )
  const bookerName =
    latest?.allocations.find((row) => row.riderId === bookerId)?.displayName ??
    "the booking lead"
  const fareHint = latest
    ? isBooker && pendingJoinerAcks
      ? "Waiting for co-riders to acknowledge."
      : !isBooker &&
          latest.status === "PENDING" &&
          !ledger.canAcknowledge
        ? "Waiting for other riders to finish review."
        : latest.status === "ACKNOWLEDGED"
          ? riders.length === 1
            ? "Fare recorded."
            : "Everyone agreed on this fare."
          : null
    : null
  const canRevise = !!ledger.canSubmitRevision && !!latest
  const showInlineEditor = !!ledger.canSubmitRevision && !latest

  const fareEditorFields = (
    <>
      {checkAmounts && <FieldErrorSummary fields={[
        { id: "fare-amount", label: "Cab fare", error: totalError },
        ...chargeErrors.map((error, index) => ({
          id: `fare-charge-amount-${index}`, label: `Charge ${index + 1} amount`, error,
        })),
      ]} />}
      <div className="fare-submit-fields">
        <FormField id="fare-amount" label="Cab fare (₹)" hint="" error={checkAmounts ? totalError : ""}>
          <input
            ref={fareAmountRef}
            id="fare-amount"
            aria-describedby={checkAmounts && totalError ? "fare-amount-help" : undefined}
            aria-invalid={checkAmounts && !!totalError}
            inputMode="decimal"
            value={totalRupees}
            onChange={(event) => setTotalRupees(event.target.value)}
          />
        </FormField>
        <FormField
          id="fare-quote-type"
          label="Quote type"
          hint=""
        >
          <Select
            value={quoteType}
            onValueChange={(value) =>
              setQuoteType(value as "ESTIMATE" | "FINAL")
            }
          >
            <SelectTrigger
              id="fare-quote-type"
              aria-describedby="fare-quote-type-help"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent portalled={!showReviseDialog}>
              <SelectItem value="ESTIMATE">Estimate</SelectItem>
              <SelectItem value="FINAL">Final</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <p className="field-help" id="fare-quote-type-help">
          Use Final when ready to settle.
        </p>
      </div>

      {farePreview ? (
        <div
          className="fare-block fare-preview"
          aria-label="Fare split preview"
        >
          <div className="split-preview-heading">
            <h4>Split preview</h4>
            <span>₹{formatInrFromPaise(farePreview.totalPaise)} total</span>
          </div>
          <ul className="fare-allocations">
            {farePreview.rows.map((row) => {
              const label = riderLabel(row.id, actorId, riders)
              return (
                <li key={row.id}>
                  <span>{label}</span>
                  <strong>₹{formatInrFromPaise(row.totalPaise)}</strong>
                </li>
              )
            })}
          </ul>
        </div>
      ) : totalRupees.trim() && !totalError && !chargeErrors.some(Boolean) ? (
        <p className="field-help">
          Check that charges marked as included fit within the total fare.
        </p>
      ) : null}

      <Disclosure title="Optional charges & receipt" className="fare-extras">
        <div className="fare-extras-body">
          <div className="charge-list">
            <div className="charge-list-head">
              <h4>Charges</h4>
              <Button
                type="button"
                emphasis="ghost"
                disabled={busy || charges.length >= 10}
                onClick={() => setCharges((rows) => [...rows, emptyCharge()])}
              >
                Add charge
              </Button>
            </div>
            {charges.map((charge, index) => (
              <div className="fare-charge-card" key={`charge-${index}`}>
                <FormField
                  id={`fare-charge-kind-${index}`}
                  label="Kind"
                  hint=""
                >
                  <Select
                    value={charge.kind}
                    onValueChange={(kind) =>
                      setCharges((rows) =>
                        rows.map((row, i) =>
                          i === index ? { ...row, kind } : row,
                        ),
                      )
                    }
                  >
                    <SelectTrigger id={`fare-charge-kind-${index}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent portalled={!showReviseDialog}>
                      <SelectItem value="TOLL">Toll</SelectItem>
                      <SelectItem value="PARKING">Parking</SelectItem>
                      <SelectItem value="WAITING">Waiting</SelectItem>
                      <SelectItem value="OTHER">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField
                  id={`fare-charge-amount-${index}`}
                  label="Amount (₹)"
                  hint=""
                  error={checkAmounts ? chargeErrors[index] ?? "" : ""}
                >
                  <input
                    id={`fare-charge-amount-${index}`}
                    inputMode="decimal"
                    value={charge.amountRupees}
                    aria-invalid={checkAmounts && !!chargeErrors[index]}
                    aria-describedby={checkAmounts && chargeErrors[index] ? `fare-charge-amount-${index}-help` : undefined}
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
                </FormField>
                <FormField
                  id={`fare-charge-reason-${index}`}
                  label="Reason"
                  hint=""
                >
                  <input
                    id={`fare-charge-reason-${index}`}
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
                </FormField>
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
                  <span>Included in total</span>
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
            label="Receipt"
            hint="JPEG, PNG or PDF up to 5 MB."
          >
            <input
              id="fare-receipt"
              aria-describedby="fare-receipt-help"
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
              <p className="field-help">{receiptLabel}</p>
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
        </div>
      </Disclosure>
    </>
  )

  return (
    <section aria-label="Fare" className="fare-panel">
      {message && !showReviseDialog ? (
        <Status error={messageError}>{message}</Status>
      ) : null}

      {latest ? (
        <section
          className="overview-section fare-current"
          aria-labelledby="fare-current-heading"
        >
          <header className="overview-section-head">
            <div className="overview-section-copy">
              <h3 id="fare-current-heading">Current fare</h3>
              <p className="overview-section-meta">
                {quoteLabel ? `${quoteLabel} · ` : ""}
                Revision {latest.revision}
              </p>
            </div>
            <span className="overview-status-badge">
              {fareStatusChip(latest.status)}
            </span>
          </header>

          {fareHint ? <p className="overview-section-meta">{fareHint}</p> : null}

          <div className="fare-summary" aria-label="Fare summary">
            <div className="fare-total-row">
              <p className="fare-total">
                <span>Total</span>
                <strong>₹{formatInrFromPaise(latest.totalFarePaise)}</strong>
              </p>
              {canRevise ? (
                <Button
                  ref={reviseOpenerRef}
                  type="button"
                  emphasis="ghost"
                  className="fare-edit-btn"
                  disabled={busy}
                  aria-label="Revise fare"
                  onClick={() => handleOpenEditor(latest)}
                >
                  <Icon name="pencil" />
                </Button>
              ) : null}
            </div>
          </div>

          {latest.materialIncrease && latest.priorTotalPaise !== null ? (
            <Status error>
              Higher than the prior agreed{" "}
              ₹{formatInrFromPaise(latest.priorTotalPaise)}.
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
                      {!charge.includedInTotal ? (
                        <small>Outside total</small>
                      ) : null}
                    </span>
                    <strong>₹{formatInrFromPaise(charge.amountPaise)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="fare-block">
            <h4>Split</h4>
            <ul className="fare-allocations">
              {latest.allocations.map((row) => {
                const mine = row.riderId === actorId
                return (
                  <li key={row.riderId}>
                    <span>
                      {mine ? "You" : row.displayName}
                      <small>
                        {decisionLabel(row.decision, row.riderId === bookerId)}
                      </small>
                    </span>
                    <strong>₹{formatInrFromPaise(row.totalSharePaise)}</strong>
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
                busy={busy}
                disabled={busy}
                onClick={() => void openReceipt(latest.receiptId!)}
              >
                View receipt
              </Button>
            ) : null}
            {ledger.canAcknowledge && latest.status === "PENDING" ? (
              <Button
                type="button"
                busy={busy}
                disabled={busy}
                onClick={() => void decide("ACKNOWLEDGE", latest.id)}
              >
                Agree to fare
              </Button>
            ) : null}
            {ledger.canDispute && latest.status === "PENDING" ? (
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
                Dispute
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {showInlineEditor ? (
        <section
          className="overview-section fare-submit"
          aria-labelledby="fare-submit-heading"
        >
          <header className="overview-section-head">
            <div className="overview-section-copy">
              <h3 id="fare-submit-heading">Enter the total fare</h3>
              <p className="overview-section-meta">
                Co-riders will review their shares.
              </p>
            </div>
          </header>
          {fareEditorFields}
          <Button
            type="button"
            busy={busy}
            disabled={!canSubmitFare || busy}
            onClick={handleSubmit}
          >
            Submit fare
          </Button>
        </section>
      ) : null}

      {showReviseDialog ? (
        <Dialog
          ref={reviseDialogRef}
          className="dialog fare-revise-dialog"
          aria-labelledby={`${reviseDialogId}-title`}
          aria-describedby={`${reviseDialogId}-description`}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key !== "Tab") return
            const items = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, a[href], [tabindex="0"]',
              ),
            ]
            const first = items[0]
            const last = items.at(-1)
            if (!first || !last) {
              event.preventDefault()
              event.currentTarget.focus()
            } else if (
              event.shiftKey &&
              (document.activeElement === first ||
                document.activeElement === event.currentTarget)
            ) {
              event.preventDefault()
              last.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault()
              first.focus()
            }
          }}
          onCancel={(event) => {
            event.preventDefault()
            handleCloseEditor()
          }}
        >
          <h2 id={`${reviseDialogId}-title`}>Revise fare</h2>
          <p id={`${reviseDialogId}-description`}>
            Enter the new total for review.
          </p>
          <div className="fare-revise-body">{fareEditorFields}</div>
          {message ? <Status error={messageError}>{message}</Status> : null}
          <div className="actions">
            <Button
              ref={reviseCancelRef}
              type="button"
              emphasis="outline"
              intent="neutral"
              disabled={busy}
              onClick={handleCloseEditor}
            >
              Cancel
            </Button>
            <Button
              type="button"
              busy={busy}
              disabled={!canSubmitFare}
              onClick={handleSubmit}
            >
              Submit revision
            </Button>
          </div>
        </Dialog>
      ) : null}

      {!latest && !ledger.canSubmitRevision ? (
        <EmptyState icon="wallet" title="Waiting for the fare">
          {bookerName} will enter the cab quote. You can agree to it here
          afterward.
        </EmptyState>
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
