"use client";
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react";
import type { JoinInboxData, JoinReview, MemberPool } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
import { errorText, isUncertainMutation } from "../lib/api";
import { localTimeCompact } from "../lib/time-zone"
import { activityRealtime } from "../lib/activity-realtime";
import { Button, Status } from "./ui";
import { Disclosure, EmptyState } from "./workspace-ui";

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
    <div className="join-proposal">
      <dl className="join-proposal-facts">
        <div>
          <dt>Pickup</dt>
          <dd>
            {review.plan
              ? localTimeCompact(
                  new Date(review.plan.departureMs).toISOString(),
                  timeZone,
                )
              : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Expires</dt>
          <dd>{localTimeCompact(review.expiresAt, timeZone)}</dd>
        </div>
        {review.plan ? (
          <div>
            <dt>Drive</dt>
            <dd>
              {(review.plan.distanceM / 1000).toFixed(1)} km ·{" "}
              {duration(review.plan.durationS)}
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="field-help">Times shown in {timeZone}.</p>
      {(review.preferences.womenOnly || review.preferences.verifiedOnly) && (
        <p className="join-proposal-prefs">
          {[
            review.preferences.womenOnly ? "Women-only" : null,
            review.preferences.verifiedOnly ? "Phone-verified riders" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      <section className="join-proposal-section" aria-labelledby="join-impact">
        <h4 id="join-impact">Impact on riders</h4>
        <ul className="join-impact-list">
          {review.riders.map((r) => {
            const delta =
              r.proposedDurationS !== null
                ? Math.max(0, r.proposedDurationS - r.soloDurationS)
                : null
            return (
              <li key={r.id}>
                <div className="join-impact-head">
                  <strong>
                    {names.get(r.id)}
                    {r.id === review.requesterId ? (
                      <span className="join-impact-tag">Joining</span>
                    ) : null}
                  </strong>
                  <span>
                    {r.seats} {r.seats === 1 ? "seat" : "seats"} ·{" "}
                    {r.luggageUnits} bag
                    {r.luggageUnits === 1 ? "" : "s"}
                  </span>
                </div>
                <p>
                  {r.proposedDurationS === null || r.proposedDistanceM === null
                    ? "Proposed drive unavailable"
                    : `${duration(r.proposedDurationS)} · ${(r.proposedDistanceM / 1000).toFixed(1)} km`}
                  {delta !== null ? ` · +${duration(delta)} vs solo` : ""}
                </p>
                {r.needsConsent ? (
                  <p className="join-impact-consent">
                    {r.consent === "ACCEPT"
                      ? "Agreed"
                      : r.consent === "DECLINE"
                        ? "Declined — host cannot finalize"
                        : "Agreement still needed"}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>

      {review.plan ? (
        <section className="join-proposal-section" aria-labelledby="join-stops">
          <h4 id="join-stops">Proposed stop order</h4>
          <ol className="ride-route-timeline join-proposal-stops">
            {review.plan.stops.map((stop, i) => (
              <li key={stop.id}>
                <span
                  className={
                    stop.kind === "PICKUP"
                      ? "ride-route-stop-mark ride-route-stop-mark--pickup"
                      : "ride-route-stop-mark ride-route-stop-mark--drop"
                  }
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <div className="ride-route-stop-copy">
                  <p className="ride-route-stop-kind">
                    {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"}
                    <span aria-hidden="true"> · </span>
                    {names.get(stop.riderId)}
                    {stop.riderId === review.requesterId ? " · new" : ""}
                  </p>
                  <p className="ride-route-stop-place">{stop.point.label}</p>
                </div>
              </li>
            ))}
          </ol>
          {segments && segments.length > 0 ? (
            <p className="field-help join-proposal-capacity">
              Maximum use{" "}
              {Math.max(...segments.map((s) => s.seats))}/
              {review.capacity.seats} seats ·{" "}
              {Math.max(...segments.map((s) => s.luggage))}/
              {review.capacity.luggageUnits} luggage units. This route estimate doesn’t change the fare or book a cab.
            </p>
          ) : (
            <p className="field-help join-proposal-capacity">
              Road estimate only — no fare change and no cab booking.
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function JoinInbox({
  pool,
  session,
  active,
  timeZone,
  onChanged,
  onDecisionPendingChange,
  hideEmpty = false,
}: {
  pool: MemberPool
  session: RiderSession
  active: boolean
  timeZone: string
  onChanged: () => Promise<void>
  onDecisionPendingChange: (pending: boolean) => void
  /** When true, render nothing until a pending or accepted request exists. */
  hideEmpty?: boolean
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
    inboxPanel = useRef<HTMLElement>(null),
    opener = useRef<string | null>(null),
    pending = useRef<{
      requestId: string;
      role: "HOST" | "MEMBER";
      version: number;
      decision: "ACCEPT" | "DECLINE";
      key: string;
    } | null>(null);
  // A decision can change the ride version and the available booking actions.
  // Release the guard on unmount too, e.g. when switching tabs mid-request.
  useEffect(() => {
    if (!sending) return
    onDecisionPendingChange(true)
    return () => onDecisionPendingChange(false)
  }, [sending, onDecisionPendingChange])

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
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const resume = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void refresh();
      }
    };
    const unsub = activityRealtime.subscribe((event) => {
      if (
        !event.scopes.includes("inbox") &&
        !event.scopes.includes("rides")
      )
        return;
      if (event.poolId && event.poolId !== pool.id) return;
      void refresh();
    });
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(tick);
      unsub();
      document.removeEventListener("visibilitychange", resume);
      request.current?.abort();
      request.current = null;
    };
  }, [active, state, pool.id, pool.version, refresh]);
  function returnToRequest() {
    setReview(null)
    setMessage("")
    requestAnimationFrame(() => {
      const requests = inboxPanel.current
      if (!requests) return
      const button = Array.from(requests.querySelectorAll<HTMLButtonElement>("[data-request]"))
        .find(item => item.dataset.request === opener.current)
      if (button && !button.disabled) button.focus()
      else requests.focus()
    })
  }

  async function open(id: string) {
    if (!active || state !== "ready" || pending.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    opener.current = id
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
      // Collapsing a long review can leave the confirmation above the viewport.
      const panel = inboxPanel.current
      const viewport = panel?.closest(".ride-workspace-panels")
      if (panel?.getClientRects().length && viewport) viewport.scrollTop = 0
    } catch (e) {
      if (controller.signal.aborted || !mounted.current) return;
      fail(e);
      setError(true);
      const unknown = isUncertainMutation(e, uncertain);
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
  const pendingRequests =
    inbox?.requests.filter((item) => item.status === "PENDING") ?? []
  const acceptedRequests =
    inbox?.requests.filter((item) => item.status === "ACCEPTED") ?? []
  const rejectedRequests =
    inbox?.requests.filter((item) => item.status === "DECLINED") ?? []
  const closedRequests =
    inbox?.requests.filter(
      (item) => item.status === "EXPIRED" || item.status === "SUPERSEDED",
    ) ?? []
  const requestCount =
    pendingRequests.length +
    acceptedRequests.length +
    rejectedRequests.length +
    closedRequests.length
  const isEmpty = !!inbox && requestCount === 0
  const handleRefresh = () => {
    setMessage("")
    setReview(null)
    void refresh()
  }
  const historyCount = rejectedRequests.length + closedRequests.length
  // Overview: stay mounted for realtime refresh, but show nothing until a request arrives.
  if (hideEmpty && !review && !message && requestCount === 0) return null

  const requestMeta = (item: {
    seats: number
    luggageUnits: number
  }) => (
    <>
      {item.seats} {item.seats === 1 ? "seat" : "seats"}
      <span aria-hidden="true"> · </span>
      {item.luggageUnits} bag{item.luggageUnits === 1 ? "" : "s"}
    </>
  )

  return (
    <section
      ref={inboxPanel}
      tabIndex={-1}
      className="join-inbox overview-section"
      data-history-only={!review && !isEmpty && !pendingRequests.length || undefined}
      aria-label="Join requests"
    >
      {!review && pendingRequests.length > 0 ? (
        <header className="overview-section-head">
          <div className="overview-section-copy">
            <h3 id="overview-requests-heading">Join requests</h3>
          </div>
          <span className="overview-status-badge" role="status" aria-atomic="true">
            {pendingRequests.length} pending
          </span>
        </header>
      ) : null}
      {message ? <Status error={error}>{message}</Status> : null}
      {isEmpty && !review && !hideEmpty ? (
        <EmptyState
          icon="person"
          title="No join requests yet"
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
          When someone asks to join, review their route impact here before you
          accept.
        </EmptyState>
      ) : null}
      {inbox?.truncated ? (
        <p className="field-help">Showing the first 50 join requests.</p>
      ) : null}
      {pendingRequests.length > 0 && !review ? (
        <ul className="join-request-list" aria-label="Pending join requests">
          {pendingRequests.map((item) => {
            const live = now < Date.parse(item.expiresAt)
            return (
              <li className="join-request-card" key={item.requestId}>
                <div className="join-request-copy">
                  <strong>{item.requesterName}</strong>
                  <span>
                    {requestMeta(item)}
                    <span aria-hidden="true"> · </span>
                    {live
                      ? `Expires ${localTimeCompact(item.expiresAt, timeZone)}`
                      : `Expired ${localTimeCompact(item.expiresAt, timeZone)}`}
                  </span>
                </div>
                {live ? (
                  <Button
                    type="button"
                    disabled={state !== "ready" || !!pending.current}
                    data-request={item.requestId}
                    onClick={() => void open(item.requestId)}
                    aria-label={`Review request from ${item.requesterName}`}
                  >
                    Review
                  </Button>
                ) : (
                  <span className="join-request-badge">Expired</span>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
      {acceptedRequests.length > 0 && !review ? (
        <Disclosure className="join-history" title={`Accepted requests (${acceptedRequests.length})`}>
          <ul className="join-request-list" aria-label="Accepted join requests">
            {acceptedRequests.map((item) => (
              <li
                className="join-request-card join-request-card--accepted"
                key={item.requestId}
              >
                <div className="join-request-copy">
                  <strong>{item.requesterName}</strong>
                  <span>
                    {requestMeta(item)}
                    {item.respondedAt ? (
                      <>
                        <span aria-hidden="true"> · </span>
                        Joined {localTimeCompact(item.respondedAt, timeZone)}
                      </>
                    ) : null}
                  </span>
                </div>
                <span className="join-request-badge">Accepted</span>
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
      {historyCount > 0 && !review ? (
        <Disclosure
          title={`${historyCount} closed request${historyCount === 1 ? "" : "s"}`}
          className="join-history"
        >
          {rejectedRequests.length > 0 ? (
            <ul
              className="join-request-list"
              aria-label="Rejected join requests"
            >
              {rejectedRequests.map((item) => (
                <li
                  className="join-request-card join-request-card--rejected"
                  key={item.requestId}
                >
                  <div className="join-request-copy">
                    <strong>{item.requesterName}</strong>
                    <span>
                      {requestMeta(item)}
                      {item.respondedAt ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          Declined{" "}
                          {localTimeCompact(item.respondedAt, timeZone)}
                        </>
                      ) : null}
                    </span>
                  </div>
                  <span className="join-request-badge">Rejected</span>
                </li>
              ))}
            </ul>
          ) : null}
          {closedRequests.length > 0 ? (
            <ul className="join-request-list" aria-label="Closed join requests">
              {closedRequests.map((item) => (
                <li
                  className="join-request-card join-request-card--closed"
                  key={item.requestId}
                >
                  <div className="join-request-copy">
                    <strong>{item.requesterName}</strong>
                    <span>
                      {requestMeta(item)}
                      <span aria-hidden="true"> · </span>
                      {item.respondedAt
                        ? localTimeCompact(item.respondedAt, timeZone)
                        : `Expired ${localTimeCompact(item.expiresAt, timeZone)}`}
                    </span>
                  </div>
                  <span className="join-request-badge">
                    {item.status === "SUPERSEDED" ? "Superseded" : "Expired"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Disclosure>
      ) : null}
      {review ? (
        <section
          className="command-review"
          aria-label="Incoming request review"
        >
          <header className="command-review-head">
            <h3 tabIndex={-1} ref={title}>
              Review join request
            </h3>
            {requestCount > 0 ? (
              <Button
                type="button"
                emphasis="ghost"
                disabled={sending || uncertain}
                onClick={returnToRequest}
              >
                Back to list
              </Button>
            ) : null}
          </header>
          <JoinProposal
            review={review}
            timeZone={timeZone}
            actor={session.profile!.id}
          />
          {!fresh && !uncertain ? (
            <Status error>
              This proposal expired or changed. Refresh and open a current
              request.
            </Status>
          ) : null}
          {review.role === "HOST" && missing ? (
            <Status>
              A co-rider still needs to agree before you can accept.
            </Status>
          ) : null}
          <div className="join-review-actions">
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
                  Refresh review
                </Button>
              </>
            )}
          </div>
        </section>
      ) : null}
    </section>
  );
}
