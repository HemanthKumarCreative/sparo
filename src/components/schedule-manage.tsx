"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PublicScheduledMatchCard,
  ScheduledListing,
} from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { localTimestamp } from "../lib/time-zone";
import { Button, FormField, Status } from "./ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { EmptyState } from "./workspace-ui";

export function ScheduleManage({
  session,
  listing,
  timeZone,
  onClose,
  onChanged,
}: {
  session: ReturnType<typeof useRiderSession>;
  listing: ScheduledListing;
  timeZone: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { api, state, fail } = session;
  const [version, setVersion] = useState(listing.version);
  const [status, setStatus] = useState(listing.status);
  const [matches, setMatches] = useState<PublicScheduledMatchCard[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [proposals, setProposals] = useState<
    {
      proposalId: string;
      version: number;
      status: string;
      expiresAt: string;
      poolId?: string | null | undefined;
    }[]
  >([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [seatsNeeded, setSeatsNeeded] = useState<1 | 2>(
    listing.trip.seatsNeeded,
  );
  const [luggageUnits, setLuggageUnits] = useState(listing.trip.luggageUnits);
  const [womenOnly, setWomenOnly] = useState(listing.trip.womenOnly);
  const [verifiedOnly, setVerifiedOnly] = useState(listing.trip.verifiedOnly);
  const [flightNumber, setFlightNumber] = useState(
    listing.flight_number ?? "",
  );
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [review, setReview] = useState<Awaited<
    ReturnType<typeof api.viewActivation>
  > | null>(null);
  const write = useRef<AbortController | null>(null);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    if (state !== "ready") return;
    const controller = new AbortController();
    setBusy(true);
    setMessage("");
    try {
      const [matchResult, proposalResult] = await Promise.all([
        ["OPEN", "RECONFIRMED"].includes(status)
          ? api.scheduleMatches(listing.id, controller.signal)
          : Promise.resolve(null),
        api.activationProposals(listing.id, controller.signal),
      ]);
      if (controller.signal.aborted || !mounted.current) return;
      if (matchResult) {
        setMatches(matchResult.matches);
        setTruncated(matchResult.truncated);
        setVersion(matchResult.version);
      }
      setProposals(proposalResult.proposals);
    } catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        fail(error);
        setMessage(errorText(error));
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [api, fail, listing.id, state, status]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      write.current?.abort();
    };
  }, [refresh]);

  const saveEdit = async () => {
    if (state !== "ready" || write.current || status !== "OPEN") return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = await api.updateSchedule(
        listing.id,
        {
          action: "EDIT",
          expectedVersion: version,
          details: {
            trip: {
              ...listing.trip,
              seatsNeeded,
              luggageUnits,
              womenOnly,
              verifiedOnly,
            },
            flightNumber: flightNumber.trim() || null,
          },
        },
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      setVersion(result.version);
      setStatus(result.status);
      setEditing(false);
      onChanged();
      setMessage("Schedule details updated.");
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      setMessage(errorText(error));
      if (error instanceof ApiError && error.code === "SCHEDULE_VERSION_CONFLICT")
        onChanged();
    } finally {
      if (write.current === controller) write.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  const runCommand = async (
    action: "RECONFIRM" | "ACTIVATE",
    key = createId(),
  ) => {
    if (state !== "ready" || write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = await api.updateSchedule(
        listing.id,
        { action, expectedVersion: version },
        key,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      setVersion(result.version);
      setStatus(result.status);
      onChanged();
      await refresh();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      setMessage(errorText(error));
      if (error instanceof ApiError && error.code === "SCHEDULE_VERSION_CONFLICT")
        onChanged();
    } finally {
      if (write.current === controller) write.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  const propose = async (match: PublicScheduledMatchCard) => {
    if (state !== "ready" || write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setMessage("");
    try {
      await api.proposeActivation(
        listing.id,
        {
          otherListingId: match.listingId,
          expectedVersion: version,
          otherExpectedVersion: match.version,
        },
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      await refresh();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      setMessage(errorText(error));
    } finally {
      if (write.current === controller) write.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  const openReview = async (proposalId: string) => {
    setReviewId(proposalId);
    setReview(null);
    setMessage("");
    try {
      const view = await api.viewActivation(
        proposalId,
        AbortSignal.timeout(12000),
      );
      if (!mounted.current) return;
      setReview(view);
    } catch (error) {
      if (!mounted.current) return;
      fail(error);
      setMessage(errorText(error));
      setReviewId(null);
    }
  };

  const respond = async (decision: "ACCEPT" | "DECLINE") => {
    if (!reviewId || write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    try {
      const result = await api.respondActivation(
        reviewId,
        decision,
        createId(),
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      setReview(null);
      setReviewId(null);
      if (result.poolId) onChanged();
      await refresh();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(error);
      setMessage(errorText(error));
    } finally {
      if (write.current === controller) write.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <section className="schedule-manage" aria-label="Manage scheduled trip">
      <div className="panel-header-row">
        <h3>Manage scheduled trip</h3>
        <Button type="button" emphasis="outline" onClick={onClose}>
          Close
        </Button>
      </div>
      <p>
        {listing.trip.pickup.label} → {listing.trip.drop.label}
      </p>
      <p>
        {localTimestamp(listing.departure_start, timeZone)} to{" "}
        {localTimestamp(listing.departure_end, timeZone)}. Status: {status}.
      </p>
      {listing.flight_number && (
        <p>Flight note: {listing.flight_number}. Delays are not tracked automatically.</p>
      )}
      {message && (
        <Status error={!message.startsWith("Schedule details")}>
          {message}
        </Status>
      )}
      {status === "OPEN" && editing && (
        <div className="trip-details-fields" aria-label="Edit schedule">
          <FormField id="schedule-seats" label="Seats needed" hint="">
            <Select
              value={String(seatsNeeded)}
              onValueChange={(value) =>
                setSeatsNeeded(Number(value) as 1 | 2)
              }
            >
              <SelectTrigger id="schedule-seats">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1</SelectItem>
                <SelectItem value="2">2</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField id="schedule-luggage" label="Luggage units" hint="">
            <input
              id="schedule-luggage"
              type="number"
              min={0}
              max={20}
              value={luggageUnits}
              onChange={(event) =>
                setLuggageUnits(Number(event.target.value) || 0)
              }
            />
          </FormField>
          <FormField
            id="schedule-flight"
            label="Flight note"
            hint="Optional"
          >
            <input
              id="schedule-flight"
              value={flightNumber}
              maxLength={16}
              onChange={(event) => setFlightNumber(event.target.value)}
            />
          </FormField>
          <label className="radio-option">
            <input
              type="checkbox"
              checked={womenOnly}
              onChange={(event) => setWomenOnly(event.target.checked)}
            />
            <span>Women-only preference</span>
          </label>
          <label className="radio-option">
            <input
              type="checkbox"
              checked={verifiedOnly}
              disabled={!session.profile?.contact_shared && !verifiedOnly}
              onChange={(event) => setVerifiedOnly(event.target.checked)}
            />
            <span>Only phone-verified riders</span>
          </label>
          {!session.profile?.contact_shared && (
            <p className="field-help">{verifiedOnly ? "Turn off the unavailable phone preference to save your changes." : "This preference is currently unavailable for your account."}</p>
          )}
          <div className="action-row">
            <Button
              type="button"
              busy={busy}
              disabled={state !== "ready" || (verifiedOnly && !session.profile?.contact_shared)}
              onClick={() => void saveEdit()}
            >
              Save schedule edits
            </Button>
            <Button
              type="button"
              emphasis="outline"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Cancel edit
            </Button>
          </div>
        </div>
      )}
      <div className="action-row">
        {status === "OPEN" && !editing && (
          <Button
            type="button"
            emphasis="outline"
            busy={busy}
            disabled={state !== "ready"}
            onClick={() => setEditing(true)}
          >
            Edit schedule
          </Button>
        )}
        {status === "OPEN" && (
          <Button
            type="button"
            busy={busy}
            disabled={state !== "ready" || editing}
            onClick={() => void runCommand("RECONFIRM")}
          >
            Reconfirm readiness
          </Button>
        )}
        {status === "RECONFIRMED" && (
          <Button
            type="button"
            busy={busy}
            disabled={state !== "ready"}
            onClick={() => void runCommand("ACTIVATE")}
          >
            Activate as solo live pool
          </Button>
        )}
        <Button
          type="button"
          emphasis="outline"
          busy={busy}
          disabled={state !== "ready"}
          onClick={() => void refresh()}
        >
          Refresh matches
        </Button>
      </div>
      {["OPEN", "RECONFIRMED"].includes(status) && (
        <>
          <h4>Compatible scheduled matches</h4>
          {!matches.length && !busy && (
            <p>
              No compatible future listings right now. Keep this schedule open or
              activate alone when ready.
            </p>
          )}
          {truncated && <p>Results were truncated; refine timing if needed.</p>}
          <ul className="request-list">
            {matches.map((match) => (
              <li className="match-card" key={match.listingId}>
                <p>
                  Pickup area cell {match.pickupArea.cell} → destination{" "}
                  {match.destinationArea.cell}
                </p>
                <p>
                  Added detour about {Math.round(match.addedSeconds / 60)} minutes ·{" "}
                  {match.capacity.remainingAccountSlots} account slot left
                </p>
                <Button
                  type="button"
                  busy={busy}
                  disabled={state !== "ready" || status !== "RECONFIRMED"}
                  onClick={() => void propose(match)}
                >
                  {status === "RECONFIRMED"
                    ? "Propose shared activation"
                    : "Reconfirm before proposing"}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h4>Activation proposals</h4>
      {!proposals.length ? (
        <EmptyState icon="calendar" title="No activation proposals">
          Shared activation proposals will appear here when someone starts one.
        </EmptyState>
      ) : null}
      <ul className="request-list">
        {proposals.map((proposal) => (
          <li className="match-card" key={proposal.proposalId}>
            <p>
              {proposal.status} · expires{" "}
              {localTimestamp(proposal.expiresAt, timeZone)}
            </p>
            {proposal.poolId && <p>Linked live pool is ready in My rides.</p>}
            <Button
              type="button"
              emphasis="outline"
              onClick={() => void openReview(proposal.proposalId)}
            >
              Review proposal
            </Button>
          </li>
        ))}
      </ul>
      {review && (
        <div className="activation-review" role="region" aria-label="Activation review">
          <h4>Shared activation review</h4>
          <p>
            Your pins: {review.pickup.label} → {review.drop.label}
          </p>
          <p>
            Stops:{" "}
            {review.stops
              .map((s) => `${s.kind} (${s.rider === "YOU" ? "you" : "co-rider"})`)
              .join(" → ")}
          </p>
          <p>
            Added about {Math.round(review.addedSeconds / 60)} minutes. Quote: unavailable.
          </p>
          <p>
            Acceptances {review.acceptedCount}/2
            {review.hostIsYou ? " · you are the proposed host" : ""}.
          </p>
          {review.status === "PENDING" && !review.acceptedByYou && (
            <div className="action-row">
              <Button type="button" busy={busy} onClick={() => void respond("ACCEPT")}>
                Accept activation
              </Button>
              <Button
                type="button"
                emphasis="outline"
                intent="danger"
                busy={busy}
                onClick={() => void respond("DECLINE")}
              >
                Decline
              </Button>
            </div>
          )}
          <Button
            type="button"
            emphasis="outline"
            onClick={() => {
              setReview(null);
              setReviewId(null);
            }}
          >
            Close review
          </Button>
        </div>
      )}
    </section>
  );
}
