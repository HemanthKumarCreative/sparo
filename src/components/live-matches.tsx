"use client";
import { useEffect, useRef, useState } from "react";
import {
  publicAreaCenter,
  liveDepartureValid,
  type LiveSearchResult,
  type PublicMatchCard,
  type TripRequestData,
} from "@costride/shared";
import type { useRiderSession } from "../lib/use-rider-session";
import { ApiError, errorText } from "../lib/api";
import { localTimestamp } from "../lib/time-zone";
import { Button, Status } from "./ui";

const minutes = (seconds: number) => Math.ceil(seconds / 60);
function areaLabel(area: PublicMatchCard["pickupArea"]) {
  const point = publicAreaCenter(area);
  return `${Math.abs(point.lat).toFixed(2)}° ${point.lat < 0 ? "S" : "N"}, ${Math.abs(point.lng).toFixed(2)}° ${point.lng < 0 ? "W" : "E"}`;
}
export function MatchDetails({
  match,
  timeZone,
}: {
  match: PublicMatchCard;
  timeZone: string;
}) {
  return (
    <>
      <p>
        {match.participantCount} rider{" "}
        {match.participantCount === 1 ? "account" : "accounts"} ·{" "}
        {match.capacity.requestedSeats}{" "}
        {match.capacity.requestedSeats === 1 ? "seat" : "seats"} for your party
      </p>
      <dl className="my-4 grid grid-cols-2 gap-4 max-[799px]:grid-cols-1">
        <div>
          <dt className="text-[0.8rem] font-bold">Your estimated pickup</dt>
          <dd className="mt-1 text-[0.85rem] text-[var(--color-muted)]">
            {localTimestamp(match.estimatedPickupAt, timeZone)}
          </dd>
        </div>
        <div>
          <dt className="text-[0.8rem] font-bold">Your added drive time</dt>
          <dd className="mt-1 text-[0.85rem] text-[var(--color-muted)]">
            {minutes(match.addedSeconds)} min ·{" "}
            {(match.inVehicleDistanceM / 1000).toFixed(1)} km in the cab
          </dd>
        </div>
        <div>
          <dt className="text-[0.8rem] font-bold">
            Room on your part of the route
          </dt>
          <dd className="mt-1 text-[0.85rem] text-[var(--color-muted)]">
            {match.capacity.seatsAvailableOnYourLeg} seats and{" "}
            {match.capacity.luggageUnitsAvailableOnYourLeg} luggage units
            available; your party needs {match.capacity.requestedSeats} and{" "}
            {match.capacity.requestedLuggageUnits}.
          </dd>
        </div>
        <div>
          <dt className="text-[0.8rem] font-bold">Approximate route areas</dt>
          <dd className="mt-1 text-[0.85rem] text-[var(--color-muted)]">
            {areaLabel(match.pickupArea)} → {areaLabel(match.destinationArea)}
          </dd>
        </div>
      </dl>
      <p className="field-help">
        Area centres only, not meeting points. Your selected pickup was checked
        on the proposed route. Exact co-rider pins are private until you become
        a member.
      </p>
      <p className="field-help">
        {match.trust.verifiedContactCount} of {match.participantCount}{" "}
        rider accounts verified a phone number. This is not identity
        verification. Ride history and a fare quote are unavailable.
      </p>
      {(match.preferences.womenOnly ||
        match.preferences.verifiedContactOnly) && (
        <p>
          {match.preferences.womenOnly ? "Women-only journey. " : ""}
          {match.preferences.verifiedContactOnly
            ? "Phone-verified riders only."
            : ""}
        </p>
      )}
      <p>
        {match.requiresMemberConsent
          ? "The host and existing co-rider must agree before you can join."
          : "The host must accept your request before you join."}
      </p>
    </>
  );
}

export function LiveMatches({
  trip,
  timeZone,
  session,
  active,
  onOpenRides,
  onSchedule,
}: {
  trip: TripRequestData;
  timeZone: string;
  session: ReturnType<typeof useRiderSession>;
  active: boolean;
  onOpenRides: () => void;
  onSchedule: () => void;
}) {
  const [result, setResult] = useState<LiveSearchResult | null>(null),
    [busy, setBusy] = useState<"search" | "create" | "join" | null>(null),
    [message, setMessage] = useState(""),
    [failed, setFailed] = useState(false),
    [now, setNow] = useState(Date.now),
    [review, setReview] = useState<"create" | PublicMatchCard | null>(null),
    [uncertain, setUncertain] = useState(false);
  const request = useRef<AbortController | null>(null),
    mutation = useRef<{
      key: string;
      kind: "create" | "join";
      trip: TripRequestData;
      match?: PublicMatchCard;
    } | null>(null),
    mounted = useRef(true),
    summary = useRef<HTMLDivElement>(null),
    reviewTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review && active)
      requestAnimationFrame(() => reviewTitle.current?.focus());
  }, [review, active]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active) {
      // Read requests are disposable. A submitted command may already be committed.
      if (!mutation.current) {
        request.current?.abort();
        request.current = null;
        setBusy(null);
      }
      setResult(null);
    }
    const tick = () => setNow(Date.now());
    tick();
    if (!active) return;
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active]);
  const ready = session.state === "ready" && active,
    stale = !result || now >= Date.parse(result.validUntil),
    live = liveDepartureValid(trip.departureWindow, now);
  async function search() {
    if (!ready || request.current || mutation.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy("search");
    setResult(null);
    setReview(null);
    setFailed(false);
    setMessage("");
    try {
      const next = await session.api.searchRides(trip, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setResult(next);
      setNow(Date.now());
      requestAnimationFrame(() => summary.current?.focus());
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      session.fail(error);
      setFailed(true);
      setMessage(errorText(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(null);
      }
    }
  }
  async function submit() {
    if (!ready || request.current || !review) return;
    // Keep the exact request and key after an unknown outcome, including after expiry.
    // The server replays the original receipt before validating a new command.
    if (!mutation.current) {
      if (!live || (review !== "create" && stale)) {
        setMessage(
          "Search again and review current matches before continuing.",
        );
        return;
      }
      mutation.current = {
        key: crypto.randomUUID(),
        kind: review === "create" ? "create" : "join",
        trip,
        ...(review === "create" ? {} : { match: review }),
      };
    }
    const pending = mutation.current,
      controller = new AbortController();
    request.current = controller;
    setBusy(pending.kind);
    setMessage("");
    try {
      if (pending.kind === "create")
        await session.api.createPool(
          pending.trip,
          pending.key,
          controller.signal,
        );
      else
        await session.api.requestJoin(
          pending.match!.poolId,
          pending.match!.version,
          pending.trip,
          pending.key,
          controller.signal,
        );
      if (controller.signal.aborted || !mounted.current) return;
      mutation.current = null;
      setUncertain(false);
      setReview(null);
      setResult(null);
      // The activity screen reads authoritative membership and requests even if /me refresh fails.
      onOpenRides();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      session.fail(error);
      const unknown =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status >= 500;
      setUncertain(unknown);
      if (!unknown) {
        mutation.current = null;
        setReview(null);
        setResult(null);
      }
      setMessage(
        unknown
          ? "The result could not be confirmed. Retry the same request, or open My rides to check what was saved."
          : errorText(error),
      );
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(null);
      }
    }
  }
  return (
    <section
      className="mt-6 border-t border-[var(--color-border)] pt-5"
      aria-label="Live ride matches"
    >
      <h2>Find co-riders going your way</h2>
      <p className="text-[0.875rem]">
        We check your confirmed pins, pickup window, party and preferences
        against current rides. A request does not book a cab or reserve a seat.
      </p>
      <div className="flex flex-wrap items-center gap-[0.7rem] max-[799px]:items-stretch max-[799px]:[&_.button]:flex-1">
        <Button
          type="button"
          busy={busy === "search"}
          disabled={!ready || !!busy || !!mutation.current || !live}
          onClick={() => void search()}
        >
          {result || failed ? "Search again" : "Find live matches"}
        </Button>
        <Button type="button" emphasis="outline" onClick={onOpenRides}>
          My rides
        </Button>
      </div>
      {!live && (
        <Status error>
          This pickup window is out of date. Update your ride details above.
        </Status>
      )}
      {busy === "search" && (
        <Status>Checking compatible routes and current capacity…</Status>
      )}
      {message && <Status error>{message}</Status>}
      {failed && (
        <p>
          We could not complete the search. Your confirmed pins and ride details
          are unchanged.
        </p>
      )}
      {result && (
        <div ref={summary} tabIndex={-1}>
          <h3>
            {result.matches.length
              ? `${result.matches.length} compatible ${result.matches.length === 1 ? "ride" : "rides"}`
              : result.truncated
                ? "Search incomplete"
                : "No compatible rides found right now"}
          </h3>
          {result.truncated && (
            <Status>
              Only part of the available rides could be checked. More matches
              may exist; search again.
            </Status>
          )}
          {!result.matches.length && !result.truncated && (
            <p>
              You can search again or publish your own live pool so other riders
              can request to join.
            </p>
          )}
          <p className="field-help">
            Ranked by added drive time. Road estimates exclude live traffic and
            do not confirm safe curb or terminal access. Checked{" "}
            {localTimestamp(result.checkedAt, timeZone)}; listings indexed{" "}
            {localTimestamp(result.indexedAt, timeZone)}.
          </p>
          {stale && (
            <Status error>
              These results have expired. Search again before choosing a ride.
            </Status>
          )}
          <ol className="my-4 grid list-none gap-4 p-0">
            {result.matches.map((match, i) => (
              <li
                className="m-0 break-words rounded-[0.8rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                key={match.poolId}
              >
                <h3 className="!mb-2">Ride option {i + 1}</h3>
                <p className="text-[0.85rem] text-[var(--color-muted)]">
                  {localTimestamp(match.estimatedPickupAt, timeZone)}
                </p>
                <dl className="my-4 grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-3 border-y border-[var(--color-border)] py-3">
                  <div>
                    <dt className="mb-1 text-[0.72rem] text-[var(--color-muted)]">
                      Added drive
                    </dt>
                    <dd className="m-0 text-[1.4rem] leading-tight font-semibold tracking-tight">
                      +{minutes(match.addedSeconds)} min
                    </dd>
                  </div>
                  <div>
                    <dt className="mb-1 text-[0.72rem] text-[var(--color-muted)]">
                      Your distance
                    </dt>
                    <dd className="m-0 text-[1.4rem] leading-tight font-semibold tracking-tight">
                      {(match.inVehicleDistanceM / 1000).toFixed(1)} km
                    </dd>
                  </div>
                  <div>
                    <dt className="mb-1 text-[0.72rem] text-[var(--color-muted)]">
                      Seats available
                    </dt>
                    <dd className="m-0 text-[1.4rem] leading-tight font-semibold tracking-tight">
                      {match.capacity.seatsAvailableOnYourLeg}
                    </dd>
                  </div>
                </dl>
                <p className="field-help">
                  {match.participantCount} co-rider{" "}
                  {match.participantCount === 1 ? "account" : "accounts"} ·{" "}
                  {match.capacity.luggageUnitsAvailableOnYourLeg} luggage units
                  available. Review the route and preferences before requesting
                  to join.
                </p>
                <Button
                  type="button"
                  className="!w-full"
                  emphasis="outline"
                  disabled={!ready || !!busy || stale || !!mutation.current}
                  onClick={() => {
                    setMessage("");
                    setReview(match);
                  }}
                >
                  Review ride option {i + 1}
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}
      {(result || failed) && !session.profile?.pool_id && (
        <Button
          type="button"
          className="!mt-[0.6rem] !me-2"
          emphasis="outline"
          disabled={!ready || !!busy || !!mutation.current || !live}
          onClick={() => {
            setMessage("");
            setReview("create");
          }}
        >
          Review new live pool
        </Button>
      )}
      {(result || failed) && (
        <Button
          type="button"
          className="!mt-[0.6rem] !me-2"
          emphasis="outline"
          disabled={!ready || !!busy || !!mutation.current}
          onClick={onSchedule}
        >
          Schedule this trip
        </Button>
      )}
      {session.profile?.pool_id && (
        <Status>
          You already have an active ride. Review it in My rides before
          publishing another.
        </Status>
      )}
      {review && (
        <section
          className="my-5 rounded-[0.8rem] border border-[var(--color-primary)] bg-[var(--surface-soft)] p-5 text-[0.875rem]"
          aria-label={
            review === "create"
              ? "Publish live pool review"
              : "Join request review"
          }
        >
          <h3 ref={reviewTitle} tabIndex={-1}>
            {review === "create"
              ? "Publish your live pool?"
              : "Request to join this ride?"}
          </h3>
          <p>
            {trip.pickup.label} → {trip.drop.label}
          </p>
          <p>
            {localTimestamp(trip.departureWindow.start, timeZone)} to{" "}
            {localTimestamp(trip.departureWindow.end, timeZone)}.{" "}
            {trip.seatsNeeded} {trip.seatsNeeded === 1 ? "seat" : "seats"},{" "}
            {trip.luggageUnits} luggage units.
          </p>
          {review === "create" ? (
            <p>
              Your listing remains discoverable for up to 30 minutes, ending
              sooner when your pickup window ends. Other riders must request to
              join and you must accept. You arrange the cab separately; no fare
              or cab is booked by publishing.
            </p>
          ) : (
            <>
              <MatchDetails match={review} timeZone={timeZone} />
              <p>
                Sending shares your selected pickup and destination with the
                current pool members so they can review the route. Your request
                lasts up to two minutes. Your own unmatched listing, if any,
                closes only after this request is accepted. Current route and
                capacity are checked again when you send.
              </p>
            </>
          )}
          <div className="flex flex-wrap items-center gap-[0.7rem] max-[799px]:items-stretch max-[799px]:[&_.button]:flex-1">
            <Button
              type="button"
              busy={busy === "create" || busy === "join"}
              disabled={
                !ready ||
                busy === "search" ||
                (!uncertain && (!live || (review !== "create" && stale)))
              }
              onClick={() => void submit()}
            >
              {uncertain
                ? "Retry the same request"
                : review === "create"
                  ? "Publish live pool"
                  : "Send join request"}
            </Button>
            {!uncertain && (
              <Button
                type="button"
                emphasis="ghost"
                disabled={!!busy}
                onClick={() => setReview(null)}
              >
                Keep reviewing
              </Button>
            )}
          </div>
        </section>
      )}
    </section>
  );
}
