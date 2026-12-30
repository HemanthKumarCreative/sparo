"use client"
import { MatchesSkeleton } from "./screen-skeletons"
import { useDeadlineClock } from "../lib/use-deadline-clock"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  publicAreaCenter,
  defaultPolicy,
  liveDepartureValid,
  liveDepartureDeadlines,
  liveDiscoveryExpiry,
  type LiveSearchResult,
  type PublicMatchCard,
  type TripRequestData,
} from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
import { ApiError, errorText, isUncertainMutation } from "../lib/api"
import { localTimestamp, localTimeCompact, pickupWindow } from "../lib/time-zone"
import { Button, Status } from "./ui"
import { Disclosure } from "./workspace-ui"
import { cn } from "@/lib/utils"

const minutes = (seconds: number) => Math.ceil(seconds / 60)
const discoveryLifetimeMs = defaultPolicy.discoveryLifetimeSeconds * 1000

const leaveSkewMinutes = (
  match: PublicMatchCard,
  trip: TripRequestData,
) =>
  Math.round(
    Math.abs(
      Date.parse(match.departureWindow.start) -
        Date.parse(trip.departureWindow.start),
    ) / 60_000,
  )

function areaLabel(area: PublicMatchCard["pickupArea"]) {
  const point = publicAreaCenter(area)
  return `${Math.abs(point.lat).toFixed(2)}° ${point.lat < 0 ? "S" : "N"}, ${Math.abs(point.lng).toFixed(2)}° ${point.lng < 0 ? "W" : "E"}`
}

export function MatchDetails({
  match,
  timeZone,
  trip,
  expanded,
}: {
  match: PublicMatchCard
  timeZone: string
  trip?: TripRequestData
  expanded: boolean
}) {
  const skew = trip ? leaveSkewMinutes(match, trip) : null
  return (
    <div className="match-details-body">
      <p><strong>Estimated pickup</strong> · {localTimeCompact(match.estimatedPickupAt, timeZone)}</p>
      <p>{match.fitPercent}% fit · {minutes(match.addedSeconds)} min extra · {match.participantCount} {match.participantCount === 1 ? "rider account" : "rider accounts"}</p>
      <Disclosure title="Route, seats and luggage" open={expanded} className="match-breakdown">
        <dl className="match-details-grid">
          <div>
            <dt>Ride leave window</dt>
            <dd>
              {pickupWindow(match.departureWindow.start, match.departureWindow.end, timeZone)}
              {skew === null
                ? ""
                : skew === 0
                  ? " · aligned with yours"
                  : ` · ${skew} min from yours`}
            </dd>
          </div>
          <div>
            <dt>Time and distance</dt>
            <dd>
              {minutes(match.addedSeconds)} min extra ·{" "}
              {(match.inVehicleDistanceM / 1000).toFixed(1)} km in the cab
            </dd>
          </div>
          <div>
            <dt>Room on your part of the route</dt>
            <dd>
              {match.capacity.seatsAvailableOnYourLeg} seats · {match.capacity.luggageUnitsAvailableOnYourLeg} luggage units available
            </dd>
          </div>
          <div>
            <dt>Approximate route areas</dt>
            <dd>
              {areaLabel(match.pickupArea)} → {areaLabel(match.destinationArea)}
            </dd>
          </div>
        </dl>
        <p className="field-help">
          Area centres only, not meeting points. Exact co-rider pins stay private
          until you become a member.
        </p>
        <p className="field-help">Route fit does not verify a rider’s identity or phone number.</p>
      </Disclosure>
      {(match.preferences.womenOnly ||
        match.preferences.verifiedContactOnly) && (
        <p>
          {match.preferences.womenOnly ? "Women-only journey. " : ""}
          {match.preferences.verifiedContactOnly
            ? "A phone preference was requested. Verification is unavailable."
            : ""}
        </p>
      )}
      <p>
        {match.requiresMemberConsent
          ? "The host and existing co-rider must agree before you can join."
          : "The host must approve your request."}
      </p>
    </div>
  )
}

export function LiveMatches({
  trip,
  timeZone,
  session,
  active,
  onOpenRides,
  onCreated,
  onPendingChange,
  onCreateRide,
  onSchedule,
  autoSearch = false,
  variant = "standalone",
}: {
  trip: TripRequestData
  timeZone: string
  session: RiderSession
  active: boolean
  onOpenRides: (poolId?: string) => void
  onCreated?: () => Promise<void>
  onPendingChange?: (pending: boolean) => void
  onCreateRide?: (
    trip: TripRequestData,
    key: string,
    signal: AbortSignal,
  ) => Promise<{ poolId: string }>
  onSchedule?: () => void
  autoSearch?: boolean
  variant?: "standalone" | "planner"
}) {
  const [result, setResult] = useState<LiveSearchResult | null>(null)
  const [busy, setBusy] = useState<"search" | "create" | "join" | null>(null)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const now = useDeadlineClock(active, [
    ...liveDepartureDeadlines(trip.departureWindow),
    Date.parse(trip.departureWindow.start) - discoveryLifetimeMs,
    result ? Date.parse(result.validUntil) : Infinity,
  ])
  const [review, setReview] = useState<"create" | PublicMatchCard | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const request = useRef<AbortController | null>(null)
  const mutation = useRef<{
    key: string
    kind: "create" | "join"
    trip: TripRequestData
    match?: PublicMatchCard
  } | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    onPendingChange?.(busy === "create" || busy === "join" || uncertain)
  }, [busy, uncertain, onPendingChange])
  const summary = useRef<HTMLDivElement>(null)
  const planner = variant === "planner"
  const [showBreakdown, setShowBreakdown] = useState(false)
  const opener = useRef<HTMLButtonElement | null>(null)
  const reviewTitle = useRef<HTMLHeadingElement>(null)
  const tripKey = [
    trip.pickup.lat,
    trip.pickup.lng,
    trip.drop.lat,
    trip.drop.lng,
    trip.departureWindow.start,
    trip.departureWindow.end,
    trip.seatsNeeded,
    trip.luggageUnits,
    trip.womenOnly,
    trip.verifiedOnly,
  ].join(":")

  useEffect(() => {
    if (!review || !active) return
    const frame = requestAnimationFrame(() => {
      const title = reviewTitle.current
      if (!title) return
      title.focus({ preventScroll: true })
      if (planner) title.closest(".rider-app-main")?.scrollTo({ top: 0, behavior: "instant" })
      else title.scrollIntoView({ block: "start" })
    })
    return () => cancelAnimationFrame(frame)
  }, [review, active, planner])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      request.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!active) {
      if (!mutation.current) {
        request.current?.abort()
        request.current = null
        setBusy(null)
      }
      if (!mutation.current) {
        setResult(null)
        setReview(null)
      }
    }
  }, [active])

  const ready = session.state === "ready" && active
  const stale = !result || now >= Date.parse(result.validUntil)
  const live = liveDepartureValid(trip.departureWindow, now)
  const tripRef = useRef(trip)
  tripRef.current = trip
  const sessionRef = useRef(session)
  sessionRef.current = session

  const search = useCallback(async () => {
    if (!ready || request.current || mutation.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy("search")
    setResult(null)
    setReview(null)
    setFailed(false)
    setMessage("")
    try {
      const next = await sessionRef.current.api.searchRides(
        tripRef.current,
        controller.signal,
      )
      if (controller.signal.aborted || !mounted.current) return
      setResult(next)
      requestAnimationFrame(() => {
        const target = summary.current
        if (!target) return
        target.focus({ preventScroll: true })
        target.closest(".rider-app-main")?.scrollTo({ top: 0, behavior: "instant" })
      })
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return
      sessionRef.current.fail(error)
      setFailed(true)
      setMessage(errorText(error))
    } finally {
      if (request.current === controller) {
        request.current = null
        if (mounted.current) setBusy(null)
      }
    }
  }, [ready])

  useEffect(() => {
    if (!autoSearch || !active || !ready || !live) return
    if (mutation.current) return
    void search()
    return () => {
      // The shared controller may now belong to a join or create request.
      if (!mutation.current) {
        request.current?.abort()
        request.current = null
        setBusy(null)
      }
    }
  }, [autoSearch, active, ready, live, tripKey, search])

  async function submit() {
    if (!ready || request.current || !review) return
    if (!mutation.current) {
      if (!live || (review !== "create" && stale)) {
        setMessage(
          "Search again and review current matches before continuing.",
        )
        return
      }
      mutation.current = {
        key: createId(),
        kind: review === "create" ? "create" : "join",
        trip,
        ...(review === "create" ? {} : { match: review }),
      }
    }
    const pending = mutation.current
    const controller = new AbortController()
    request.current = controller
    setBusy(pending.kind)
    setMessage("")
    try {
      if (pending.kind === "create") {
        const created = onCreateRide
          ? await onCreateRide(pending.trip, pending.key, controller.signal)
          : await session.api.createPool(
              pending.trip,
              pending.key,
              controller.signal,
            )
        if (controller.signal.aborted || !mounted.current) return
        mutation.current = null
        setUncertain(false)
        setReview(null)
        setResult(null)
        if (!onCreateRide) {
          session.publish({
            ...session.profile!,
            pool_id: created.poolId,
          })
        }
        onOpenRides(created.poolId)
        await onCreated?.()
      } else {
        await session.api.requestJoin(
          pending.match!.poolId,
          pending.match!.version,
          pending.trip,
          pending.key,
          controller.signal,
        )
        if (controller.signal.aborted || !mounted.current) return
        mutation.current = null
        setUncertain(false)
        setReview(null)
        setResult(null)
        onOpenRides()
        await onCreated?.()
      }
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return
      session.fail(error)
      if (error instanceof ApiError && error.code === "OFFLINE") {
        if (!uncertain) mutation.current = null
        setMessage(errorText(error))
        return
      }
      const unknown = isUncertainMutation(error, uncertain)
      setUncertain(unknown)
      if (!unknown) {
        mutation.current = null
        setReview(null)
        setResult(null)
        setFailed(true)
      }
      setMessage(
        unknown
          ? "The result could not be confirmed. Retry the same request, or open My rides to check what was saved."
          : errorText(error),
      )
    } finally {
      if (request.current === controller) {
        request.current = null
        if (mounted.current) setBusy(null)
      }
    }
  }

  const openReview = (button: HTMLButtonElement, choice: "create" | PublicMatchCard, showDetails = false) => {
    opener.current = button
    setShowBreakdown(showDetails)
    setMessage("")
    setReview(choice)
  }

  const awaitingSearch = !result && !busy && !failed && planner && live
  const openUntilDeparture =
    liveDiscoveryExpiry(trip.departureWindow, now) > now + discoveryLifetimeMs
  const hostHelp = openUntilDeparture
    ? "Invite requests until your pickup window starts. You decide who joins."
    : "Invite requests for up to 30 minutes. You decide who joins."
  return (
    <section
      className={cn("live-matches", planner && "live-matches--planner")}
      aria-label="Live ride matches"
      aria-busy={busy === "search" || undefined}
    >
      {review ? null : !planner ? (
        <>
          <h2>Find co-riders going your way</h2>
          <p className="live-matches-intro">
            We check your confirmed pins, pickup window, party and preferences
            against current rides. A request does not book a cab or reserve a
            seat.
          </p>
          <div className="live-matches-toolbar">
            <Button
              type="button"
              busy={busy === "search"}
              disabled={!ready || !!busy || !!mutation.current || !live}
              onClick={() => void search()}
            >
              {result || failed ? "Search again" : "Find live matches"}
            </Button>
            <Button type="button" emphasis="outline" onClick={() => onOpenRides()}>
              My rides
            </Button>
          </div>
        </>
      ) : (
        <header className="live-matches-head">
          <h3>Matching rides</h3>

          {(result || failed || busy === "search" || awaitingSearch) && (
            <Button
              type="button"
              emphasis="ghost"
              className="live-matches-refresh"
              disabled={!ready || !!busy || !!mutation.current || !live}
              onClick={() => void search()}
            >
              Search again
            </Button>
          )}
        </header>
      )}

      {!live ? (
        <Status error>
          This pickup window has passed. Go back to choose a new time.
        </Status>
      ) : null}
      {busy === "search" ? (
        <MatchesSkeleton label="Checking compatible routes and current capacity…" hostHelp={hostHelp} />
      ) : null}
      {message && !review ? <Status error>{message}</Status> : null}
      {failed ? (
        <p className="live-matches-fail">
          Your confirmed pins and ride details are unchanged.
        </p>
      ) : null}

      {result ? (
        <div ref={summary} tabIndex={-1} hidden={!!review} className="live-matches-summary">
          <p className={cn("live-matches-count", result.matches.length === 1 && "max-md:sr-only")} role="status">
            {result.matches.length
              ? `${result.matches.length} compatible ${result.matches.length === 1 ? "ride" : "rides"}`
              : result.truncated
                ? "Search incomplete"
                : "No compatible rides found right now"}
          </p>
          {result.truncated ? (
            <Status>
              Only part of the available rides could be checked. More matches
              may exist; search again.
            </Status>
          ) : null}
          {!result.matches.length && !result.truncated ? (
            <p className="field-help">
              You can create your own ride below so others can request to join.
            </p>
          ) : null}
          {stale ? (
            <Status error>
              These results have expired. Search again before choosing a ride.
            </Status>
          ) : null}

          <ul className="match-card-list">
            {result.matches.map((match, i) => {
              const skew = leaveSkewMinutes(match, trip)
              return (
              <li className="match-result-card" key={match.poolId}>
                <div className="match-result-top">
                  <span className="match-fit-badge" aria-label={`${match.fitPercent} percent fit`}>
                    {match.fitPercent}% fit
                  </span>
                  <span className="match-result-rank">{result.matches.length > 1 && (i === 0 ? "Best fit" : `#${i + 1}`)}</span>
                </div>
                <p className="match-result-when">
                  Pickup {localTimeCompact(match.estimatedPickupAt, timeZone)}
                  <span>{timeZone} · {skew === 0 ? "Same departure time" : `${skew} min from your time`}</span>
                </p>
                <dl className="match-result-stats">
                  <div>
                    <dt>Added drive</dt>
                    <dd>+{minutes(match.addedSeconds)} min</dd>
                  </div>
                  <div>
                    <dt>Your distance</dt>
                    <dd>{(match.inVehicleDistanceM / 1000).toFixed(1)} km</dd>
                  </div>
                  <div>
                    <dt>Seats free</dt>
                    <dd>{match.capacity.seatsAvailableOnYourLeg}</dd>
                  </div>
                </dl>
                <p className="field-help">
                  {match.participantCount} co-rider{" "}
                  {match.participantCount === 1 ? "account" : "accounts"} ·{" "}
                  {match.capacity.luggageUnitsAvailableOnYourLeg} luggage {match.capacity.luggageUnitsAvailableOnYourLeg === 1 ? "unit" : "units"} free
                </p>
                {match.preferences.womenOnly && <p className="field-help">Women only · based on self-declared profiles</p>}
                <div className="match-result-actions">
                  <Button
                    type="button"
                    emphasis="outline"
                    disabled={!ready || !!busy || stale || !!mutation.current}
                    onClick={event => openReview(event.currentTarget, match, true)}
                  >
                    View details
                  </Button>
                  <Button
                    type="button"
                    disabled={!ready || !!busy || stale || !!mutation.current}
                    onClick={event => openReview(event.currentTarget, match)}
                  >
                    Request to join
                  </Button>
                </div>
              </li>
              )
            })}

            <li className="match-result-card match-result-card--create">
              <h4>Prefer to host?</h4>
              <p className="field-help">{hostHelp}</p>
              <Button
                type="button"
                emphasis="outline"
                disabled={!ready || !!busy || !!mutation.current || !live}
                onClick={event => openReview(event.currentTarget, "create")}
              >
                Create your own ride
              </Button>
            </li>
          </ul>
          <Disclosure title="How ride fit works" className="fit-help">
            <p>
              Fit compares extra driving time with your solo drive. A 10%
              increase gives a 90% fit. The closest fits appear first, then the
              closest departure times, then the shortest extra drive.
            </p>
            <p>
              Traffic is excluded. A request does not reserve a seat or book a
              cab. Checked {localTimestamp(result.checkedAt, timeZone)}.
            </p>
          </Disclosure>
        </div>
      ) : null}

      {awaitingSearch ? (
        <MatchesSkeleton label="Looking for compatible rides…" hostHelp={hostHelp} />
      ) : null}

      {!planner && (result || failed) && onSchedule ? (
        <Button
          type="button"
          className="live-matches-schedule"
          emphasis="outline"
          disabled={!ready || !!busy || !!mutation.current}
          onClick={onSchedule}
        >
          Schedule this trip
        </Button>
      ) : null}

      {review ? (
        <section
          className="match-review-sheet"
          aria-label={
            review === "create"
              ? "Publish live pool review"
              : "Join request review"
          }
        >
          <h3 ref={reviewTitle} tabIndex={-1}>
            {review === "create"
              ? "Create your own ride?"
              : "Request to join this ride?"}
          </h3>
          {!planner && <p>{trip.pickup.label} → {trip.drop.label}</p>}
          <div className="review-booking">
            <strong>Your pickup window</strong>
            <span>{pickupWindow(trip.departureWindow.start, trip.departureWindow.end, timeZone)}</span>
            <span>{trip.seatsNeeded} {trip.seatsNeeded === 1 ? "seat" : "seats"} · {trip.luggageUnits} luggage {trip.luggageUnits === 1 ? "unit" : "units"}</span>
          </div>
          {review === "create" ? (
            <p>
              {openUntilDeparture
                ? "Your listing closes when your pickup window starts."
                : "Your listing closes in 30 minutes or at the end of your pickup window, whichever comes first."}{" "}
              You decide who joins. Creating a ride doesn’t book a cab or set a
              fare.
            </p>
          ) : (
            <>
              <MatchDetails match={review} timeZone={timeZone} trip={trip} expanded={showBreakdown} />
              <p>
                Sending shares your pickup and destination with the ride’s members.
                Your request lasts up to two minutes.
              </p>
            </>
          )}
          {message && <Status error>{message}</Status>}
          {!uncertain && review !== "create" && stale && (
            <Status error>This match has expired. Search again to see current rides.</Status>
          )}
          <div className="match-review-actions">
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
                  ? "Create ride"
                  : "Send join request"}
            </Button>
            {!uncertain ? (
              <Button
                type="button"
                emphasis="ghost"
                disabled={!!busy}
                onClick={() => {
                  setReview(null)
                  setMessage("")
                  requestAnimationFrame(() => {
                    const button = opener.current
                    if (button?.isConnected && !button.disabled) button.focus()
                    else summary.current?.focus()
                  })
                }}
              >
                Keep reviewing
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
    </section>
  )
}
