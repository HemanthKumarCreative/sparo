"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { JoinInboxData, JoinReview, MemberPool } from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { localTimeCompact, localTimestamp } from "../lib/time-zone"
import { Button, Status } from "./ui";
import { EmptyState } from "./workspace-ui";

const duration = (seconds: number) => `${Math.ceil(seconds / 60)} min`;
export function JoinProposal({
  review,
  timeZone,
  actor,
}: {
  review: JoinReview;
  timeZone: string;
  actor: string;
}) {
  const names = new Map(
    review.riders.map((r) => [r.id, r.id === actor ? "You" : r.displayName]),
  );
  const onboard = new Set<string>();
  const segments = review.plan?.stops.slice(0, -1).map((stop, index) => {
    if (stop.kind === "PICKUP") onboard.add(stop.riderId);
    else onboard.delete(stop.riderId);
    const riders = review.riders.filter((r) => onboard.has(r.id));
    return {
      index,
      seats: riders.reduce((n, r) => n + r.seats, 0),
      luggage: riders.reduce((n, r) => n + r.luggageUnits, 0),
    };
  });
  return (
    <>
      <p>
        Proposed pickup starts{" "}
        {review.plan
          ? localTimestamp(
              new Date(review.plan.departureMs).toISOString(),
              timeZone,
            )
          : "at an unavailable time"}
        . Request expires {localTimestamp(review.expiresAt, timeZone)}.
      </p>
      <p>
        {review.preferences.womenOnly ? "Women-only journey. " : ""}
        {review.preferences.verifiedOnly
          ? "Phone-verified riders only. "
          : ""}
        Contact sharing is not identity verification.
      </p>
      <h4>What changes for each rider</h4>
      <ul className="request-list">
        {review.riders.map((r) => (
          <li className="match-card" key={r.id}>
            <strong>
              {names.get(r.id)}
              {r.id === review.requesterId ? " · requesting to join" : ""}
            </strong>
            <p>
              {r.seats} {r.seats === 1 ? "seat" : "seats"} · {r.luggageUnits}{" "}
              luggage units ·{" "}
              {r.contactShared
                ? "Phone verified"
                : "Phone not verified"}
            </p>
            <p>
              {r.currentDurationS === null
                ? "No current route in this pool."
                : `Current drive: ${duration(r.currentDurationS)} · ${(r.currentDistanceM! / 1000).toFixed(1)} km.`}
            </p>
            <p>
              {r.proposedDurationS === null
                ? "Proposed drive unavailable."
                : `Proposed drive: ${duration(r.proposedDurationS)} · ${(r.proposedDistanceM! / 1000).toFixed(1)} km. ${duration(Math.max(0, r.proposedDurationS - r.soloDurationS))} above the solo baseline.`}
            </p>
            {r.needsConsent && (
              <p>
                {r.consent === "ACCEPT"
                  ? "Agreed to this proposal."
                  : r.consent === "DECLINE"
                    ? "Declined this proposal. Host cannot finalize it without agreement."
                    : "Agreement still needed."}
              </p>
            )}
          </li>
        ))}
      </ul>
      {review.plan && (
        <>
          <h4>Proposed stop order</h4>
          <ol className="stop-list">
            {review.plan.stops.map((stop, i) => (
              <li key={stop.id}>
                <strong>
                  {i + 1}. {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"} ·{" "}
                  {names.get(stop.riderId)}
                  {stop.riderId === review.requesterId ? " · new stop" : ""}
                </strong>
                <p>{stop.point.label}</p>
                <p className="coordinates">
                  {stop.point.lat.toFixed(6)}, {stop.point.lng.toFixed(6)}
                </p>
              </li>
            ))}
          </ol>
          <h4>Space between stops</h4>
          <ul>
            {segments?.map((s) => (
              <li key={s.index}>
                Stop {s.index + 1} → {s.index + 2}: {s.seats}/
                {review.capacity.seats} seats and {s.luggage}/
                {review.capacity.luggageUnits} luggage units used.
              </li>
            ))}
          </ul>
          <p className="field-help">
            {(review.plan.distanceM / 1000).toFixed(1)} km ·{" "}
            {duration(review.plan.durationS)} total estimated drive. Static road
            estimates; verify curb, road side and terminal access with the
            riders. No fare quote or price change is available. This decision
            does not book a cab.
          </p>
        </>
      )}
    </>
  );
}

export function JoinInbox({
  pool,
  session,
  active,
  timeZone,
  onChanged,
}: {
  pool: MemberPool;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  timeZone: string;
  onChanged: () => Promise<void>;
}) {
  const { api, state, fail } = session;
  const [inbox, setInbox] = useState<JoinInboxData | null>(null),
    [review, setReview] = useState<JoinReview | null>(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [sending, setSending] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null),
    write = useRef<AbortController | null>(null),
    mounted = useRef(true),
    title = useRef<HTMLHeadingElement>(null),
    pending = useRef<{
      requestId: string;
      role: "HOST" | "MEMBER";
      version: number;
      decision: "ACCEPT" | "DECLINE";
      key: string;
    } | null>(null);
  const refresh = useCallback(async () => {
    if (!active || state !== "ready" || request.current || pending.current)
      return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const next = await api.joinInbox(pool.id, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setInbox(next);
    } catch (e) {
      if (!controller.signal.aborted && mounted.current) {
        fail(e);
        setInbox(null);
        setError(true);
        setMessage(errorText(e));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }, [active, state, api, fail, pool.id]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
      write.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active || state !== "ready") {
      request.current?.abort();
      request.current = null;
      setBusy(false);
      if (!pending.current) setReview(null);
      return;
    }
    if (!pending.current) setReview(null);
    void refresh();
    const timer = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") void refresh();
    }, 10000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearInterval(tick);
      request.current?.abort();
      request.current = null;
    };
  }, [active, state, pool.version, refresh]);
  async function open(id: string) {
    if (!active || state !== "ready" || pending.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setReview(null);
    setMessage("");
    setError(false);
    try {
      const next = await api.reviewJoin(id, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setReview(next);
      setNow(Date.now());
      requestAnimationFrame(() => title.current?.focus());
    } catch (e) {
      if (!controller.signal.aborted && mounted.current) {
        fail(e);
        setError(true);
        setMessage(errorText(e));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }
  const fresh =
    !!review &&
    review.status === "PENDING" &&
    review.accepting &&
    !!review.plan &&
    review.poolVersion === pool.version &&
    review.currentVersion === pool.version &&
    now < Date.parse(review.expiresAt) &&
    now - Date.parse(review.checkedAt) < 30000 &&
    review.plan.departureMs >= now - 30000;
  const missing = review?.riders.some(
    (r) => r.needsConsent && r.consent !== "ACCEPT",
  );
  async function decide(decision: "ACCEPT" | "DECLINE") {
    if (
      !active ||
      state !== "ready" ||
      write.current ||
      !review ||
      (!pending.current && !fresh)
    )
      return;
    pending.current ??= {
      requestId: review.requestId,
      role: review.role,
      version: review.poolVersion,
      decision,
      key: createId(),
    };
    const command = pending.current,
      controller = new AbortController();
    write.current = controller;
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setSending(true);
    setMessage("");
    try {
      const result = await api.decideJoin(
        command.requestId,
        command.role,
        command.version,
        command.decision,
        command.key,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      pending.current = null;
      setUncertain(false);
      setReview(null);
      setError(false);
      setMessage(
        result.status === "AWAITING_CONSENT"
          ? "A co-rider still needs to agree. Refresh and review their response before finalizing."
          : result.status === "ACCEPTED"
            ? "The rider joined. The agreed route has been updated."
            : result.status === "DECLINED"
              ? "Join request declined."
              : result.decision === "ACCEPT"
                ? "Your agreement is saved. The host must still finalize this request."
                : "Your disagreement is saved. The host cannot accept this proposal without your agreement.",
      );
      await refresh();
      await onChanged();
    } catch (e) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(e);
      setError(true);
      const unknown =
        !(e instanceof ApiError) || e.status === 0 || e.status >= 500;
      setUncertain(unknown);
      if (!unknown) {
        pending.current = null;
        setReview(null);
        await refresh();
        await onChanged();
      }
      setMessage(
        unknown
          ? "The decision could not be confirmed. Retry the same decision to recover its saved result."
          : errorText(e),
      );
    } finally {
      if (write.current === controller) {
        write.current = null;
        if (mounted.current) setSending(false);
      }
    }
  }
  const requestCount = inbox?.requests.length ?? 0
  const isEmpty = !!inbox && requestCount === 0
  const handleRefresh = () => {
    setMessage("")
    setReview(null)
    void refresh()
  }
  return (
    <section className="join-inbox" aria-label="Incoming join requests">
      {!isEmpty ? (
        <div className="join-inbox-head">
          <p className="join-inbox-count">
            {inbox
              ? `${requestCount} pending`
              : busy
                ? "Checking…"
                : "Requests"}
          </p>
          <Button
            type="button"
            emphasis="ghost"
            busy={busy}
            disabled={state !== "ready" || !!pending.current}
            onClick={handleRefresh}
          >
            Refresh
          </Button>
        </div>
      ) : null}
      {message ? <Status error={error}>{message}</Status> : null}
      {isEmpty ? (
        <EmptyState
          icon="person"
          title="No requests yet"
          action={
            <Button
              type="button"
              emphasis="outline"
              busy={busy}
              disabled={state !== "ready" || !!pending.current}
              onClick={handleRefresh}
            >
              Check again
            </Button>
          }
        >
          Your listing is open. Matching co-riders will show up here so you can
          review their route before accepting.
        </EmptyState>
      ) : null}
      {inbox?.truncated ? (
        <p className="field-help">Showing the first 20 pending requests.</p>
      ) : null}
      {requestCount > 0 ? (
      <ul className="join-request-list">
        {inbox?.requests.map((item) => (
          <li className="join-request-card" key={item.requestId}>
            <div className="join-request-copy">
              <strong>{item.requesterName}</strong>
              <span>
                {item.seats} {item.seats === 1 ? "seat" : "seats"} ·{" "}
                {item.luggageUnits} bag
                {item.luggageUnits === 1 ? "" : "s"} · expires{" "}
                {localTimeCompact(item.expiresAt, timeZone)}
              </span>
            </div>
            <Button
              type="button"
              disabled={
                state !== "ready" ||
                !!pending.current ||
                now >= Date.parse(item.expiresAt)
              }
              onClick={() => void open(item.requestId)}
              aria-label={`Review request from ${item.requesterName}`}
            >
              Review
            </Button>
          </li>
        ))}
      </ul>
      ) : null}
      {review && (
        <section
          className="command-review"
          aria-label="Incoming request review"
        >
          <h3 tabIndex={-1} ref={title}>
            Review the proposed shared route
          </h3>
          <JoinProposal
            review={review}
            timeZone={timeZone}
            actor={session.profile!.id}
          />
          {!fresh && !uncertain && (
            <Status error>
              This proposal is expired or changed, or the pool stopped accepting
              riders. Refresh the requests and review a current proposal.
            </Status>
          )}
          {review.role === "HOST" && missing && (
            <Status>
              Existing co-rider agreement is still needed. Refresh this review
              after they respond, then finalize acceptance.
            </Status>
          )}
          <div className="actions">
            {uncertain ? (
              <Button
                type="button"
                busy={sending}
                disabled={state !== "ready"}
                onClick={() => void decide(pending.current!.decision)}
              >
                Retry the same decision
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  busy={sending}
                  disabled={
                    state !== "ready" ||
                    !fresh ||
                    (review.role === "HOST" && missing)
                  }
                  onClick={() => void decide("ACCEPT")}
                >
                  {review.role === "HOST"
                    ? "Accept rider"
                    : "Agree to this route"}
                </Button>
                <Button
                  type="button"
                  emphasis="outline"
                  intent="danger"
                  disabled={state !== "ready" || sending || !fresh}
                  onClick={() => void decide("DECLINE")}
                >
                  {review.role === "HOST"
                    ? "Decline request"
                    : "Decline route change"}
                </Button>
                <Button
                  type="button"
                  emphasis="ghost"
                  disabled={sending}
                  onClick={() => void open(review.requestId)}
                >
                  Refresh this review
                </Button>
              </>
            )}
          </div>
        </section>
      )}
    </section>
  );
}
