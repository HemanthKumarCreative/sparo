"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PublicScheduledMatchCard,
  ScheduledListing,
} from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { localTimestamp } from "../lib/time-zone";
import { Button, Status } from "./ui";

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

  const runCommand = async (
    action: "RECONFIRM" | "ACTIVATE",
    key = crypto.randomUUID(),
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
        crypto.randomUUID(),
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
        crypto.randomUUID(),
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
      {message && <Status error>{message}</Status>}
      <div className="action-row">
        {status === "OPEN" && (
          <Button
            type="button"
            busy={busy}
            disabled={state !== "ready"}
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
      {!proposals.length && <p>No shared activation proposals yet.</p>}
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
