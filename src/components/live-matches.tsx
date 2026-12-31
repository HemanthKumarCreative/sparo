"use client"
import { MatchesSkeleton } from "./screen-skeletons"
import { useDeadlineClock } from "../lib/use-deadline-clock"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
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
import { zoneLabel } from "../lib/schedule-review"
import { countOf, departureGap, MatchHeadline, MatchStats, partyLabel, windowLabel } from "./match-parts"
import { Button, Status } from "./ui"
import { Disclosure, Icon, type IconName } from "./workspace-ui"
import { cn } from "@/lib/utils"

const discoveryLifetimeMs = defaultPolicy.discoveryLifetimeSeconds * 1000

function areaLabel(area: PublicMatchCard["pickupArea"]) {
  const point = publicAreaCenter(area)
  return `${Math.abs(point.lat).toFixed(2)}° ${point.lat < 0 ? "S" : "N"}, ${Math.abs(point.lng).toFixed(2)}° ${point.lng < 0 ? "W" : "E"}`
}

const ReviewNote = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <p className="match-note"><Icon name={icon} size="sm" /><span>{children}</span></p>
)

export function MatchDetails({
  match,
  timeZone,
  trip,
  expanded,
  children,
}: {
  match: PublicMatchCard
  timeZone: string
  trip?: TripRequestData
  expanded: boolean
  /** The rider's own booking, shown between the summary and the breakdown. */
  children?: ReactNode
}) {
  const gap = trip ? departureGap(match.departureWindow, trip.departureWindow) : null
  return (
    <div className="match-details-body">
      <div className="match-review-card">
        <MatchHeadline
          at={match.estimatedPickupAt}
          timeZone={timeZone}
          percent={match.fitPercent}
          note={gap ?? "estimated"}
        />
        <MatchStats match={match} />
        {children}
      </div>
      <Disclosure title="Route, seats and luggage" open={expanded} className="match-breakdown">
        <dl className="match-details-grid">
          <div>
            <dt>Ride’s pickup window</dt>
            <dd>{windowLabel(match.departureWindow, timeZone)}</dd>
          </div>
          <div>
            <dt>Room on your part of the route</dt>
            <dd>
              {countOf(match.capacity.seatsAvailableOnYourLeg, "seat")} · {countOf(match.capacity.luggageUnitsAvailableOnYourLeg, "luggage unit")} available
            </dd>
          </div>
          <div>
            <dt>Already on this ride</dt>
            <dd>{countOf(match.participantCount, "rider account")}</dd>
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
  back,
  actions,
  context,
  onChangeTime,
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
  /** Planner chrome: controls around the heading and the rider's trip below it. */
  back?: ReactNode
  actions?: ReactNode
  context?: ReactNode
  onChangeTime?: () => void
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
  const listScroll = useRef(0)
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
    listScroll.current = button.closest(".rider-app-main")?.scrollTop ?? 0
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
  const count = result?.matches.length ?? 0
  const empty = !!result && !count && !result.truncated
  const searchLocked = !ready || !!busy || !!mutation.current || !live
  const choiceLocked = !ready || !!busy || stale || !!mutation.current
  const handleSearch = () => void search()
  const handleKeepReviewing = () => {
    setReview(null)
    setMessage("")
    requestAnimationFrame(() => {
      summary.current?.closest(".rider-app-main")?.scrollTo({ top: listScroll.current, behavior: "instant" })
      const button = opener.current
      if (button?.isConnected && !button.disabled) button.focus({ preventScroll: true })
      else summary.current?.focus()
    })
  }
  const countLabel = !result
    ? ""
    : count
      ? `${count} compatible ${count === 1 ? "ride" : "rides"}`
      : result.truncated ? "Search incomplete" : "No compatible rides found right now"
  const ownBooking = (
    <dl className="review-booking">
      <div>
        <dt>Your pickup window</dt>
        <dd>{windowLabel(trip.departureWindow, timeZone, now)}<small>{zoneLabel(timeZone)}</small></dd>
      </div>
      <div>
        <dt>Your party</dt>
        <dd>{partyLabel(trip)}</dd>
      </div>
    </dl>
  )
  const expiredWindow = !live && (
    <div className="match-problem">
      <Status error>
        {onChangeTime ? "This pickup window has passed. Choose a new time." : "This pickup window has passed. Go back to choose a new time."}
      </Status>
      {onChangeTime && !uncertain && (
        <Button type="button" emphasis="outline" disabled={!!busy} onClick={onChangeTime}>Change time</Button>
      )}
    </div>
  )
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
              disabled={searchLocked}
              onClick={handleSearch}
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
          {back}
          <div className="live-matches-title">
            <h2>Matching rides</h2>
            <p className="live-matches-count" role="status">
              {countLabel || (busy === "search" || awaitingSearch ? <span aria-hidden="true">Searching…</span> : "")}
            </p>
          </div>
          <Button
            type="button"
            emphasis="ghost"
            className="live-matches-refresh"
            aria-label="Search again"
            title="Search again"
            disabled={searchLocked}
            onClick={handleSearch}
          >
            <Icon name="refresh" size="md" />
          </Button>
          {actions}
        </header>
      )}

      {!review && context}
      {!review && expiredWindow}
      {busy === "search" ? (
        <MatchesSkeleton label="Checking compatible routes and current capacity…" hostHelp={hostHelp} />
      ) : null}
      {message && !review ? (
        <div className="match-problem">
          <Status error>{message}</Status>
          {failed && (
            <p className="live-matches-fail">
              Your confirmed pins and ride details are unchanged.
            </p>
          )}
          {failed && planner && live && (
            <Button type="button" disabled={searchLocked} onClick={handleSearch}>Try again</Button>
          )}
        </div>
      ) : null}

      {result ? (
        <div ref={summary} tabIndex={-1} hidden={!!review} className="live-matches-summary">
          {!planner && <p className="live-matches-count" role="status">{countLabel}</p>}
          {result.truncated ? (
            <Status>
              Only part of the available rides could be checked. More matches
              may exist; search again.
            </Status>
          ) : null}
          {stale && live ? (
            <div className="match-problem">
              <Status error>
                These results have expired. Search again before choosing a ride.
              </Status>
              {planner && <Button type="button" disabled={searchLocked} onClick={handleSearch}>Refresh results</Button>}
            </div>
          ) : null}

          <ul className="match-card-list" data-stale={(stale && count > 0) || undefined}>
            {result.matches.map((match, i) => (
              <li className="match-result-card" key={match.poolId}>
                <MatchHeadline
                  at={match.estimatedPickupAt}
                  timeZone={timeZone}
                  percent={match.fitPercent}
                  note={departureGap(match.departureWindow, trip.departureWindow)}
                  rank={count > 1 ? (i === 0 ? "Best fit" : `#${i + 1}`) : ""}
                />
                <MatchStats match={match} />
                <p className="match-result-meta">
                  <span><Icon name="users" size="sm" />{countOf(match.participantCount, "rider account")}</span>
                  <span><Icon name="luggage" size="sm" />{countOf(match.capacity.luggageUnitsAvailableOnYourLeg, "luggage unit")} free</span>
                  {match.preferences.womenOnly && <span><Icon name="shield" size="sm" />Women only · based on self-declared profiles</span>}
                </p>
                <div className="match-result-actions">
                  <Button
                    type="button"
                    emphasis="outline"
                    disabled={choiceLocked}
                    onClick={event => openReview(event.currentTarget, match, true)}
                  >
                    View details
                  </Button>
                  <Button
                    type="button"
                    disabled={choiceLocked}
                    onClick={event => openReview(event.currentTarget, match)}
                  >
                    Request to join
                  </Button>
                </div>
              </li>
            ))}

            <li className="match-result-card match-result-card--create" data-empty={empty || undefined}>
              <div className="match-create-copy">
                <h3>{empty ? "Be the first on this route" : "Prefer to host?"}</h3>
                <p className="field-help">
                  {empty && "No compatible rides right now. Create your own so others can request to join. "}
                  {hostHelp}
                </p>
              </div>
              <Button
                type="button"
                emphasis={empty ? "solid" : "outline"}
                disabled={searchLocked}
                onClick={event => openReview(event.currentTarget, "create")}
              >
                Create your own ride
              </Button>
            </li>
          </ul>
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
          disabled={!ready || !!busy || !!mutation.current || !live}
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
          <header className="live-matches-head">
            {planner && !uncertain && (
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="live-matches-back"
                aria-label="Back to matching rides"
                disabled={!!busy}
                onClick={handleKeepReviewing}
              >
                <Icon name="arrowLeft" size="md" />
              </Button>
            )}
            <div className="live-matches-title">
              <h2 ref={reviewTitle} tabIndex={-1}>
                {review === "create"
                  ? "Create your own ride?"
                  : "Request to join this ride?"}
              </h2>
            </div>
            {actions}
          </header>
          {context}
          {!planner && <p>{trip.pickup.label} → {trip.drop.label}</p>}
          {review === "create" ? (
            <>
              <div className="match-review-card">{ownBooking}</div>
              <div className="match-notes">
                <ReviewNote icon="clock">
                  {openUntilDeparture
                    ? "Your listing closes when your pickup window starts."
                    : "Your listing closes in 30 minutes or at the end of your pickup window, whichever comes first."}
                </ReviewNote>
                <ReviewNote icon="users">You decide who joins.</ReviewNote>
                <ReviewNote icon="info">Creating a ride doesn’t book a cab or set a fare.</ReviewNote>
              </div>
            </>
          ) : (
            <>
              <MatchDetails match={review} timeZone={timeZone} trip={trip} expanded={showBreakdown}>
                {ownBooking}
              </MatchDetails>
              <div className="match-notes">
                {review.preferences.womenOnly && <ReviewNote icon="users">Women-only journey, based on self-declared profiles.</ReviewNote>}
                {review.preferences.verifiedContactOnly && <ReviewNote icon="warning">A phone preference was requested. Verification is unavailable.</ReviewNote>}
                <ReviewNote icon="check">
                  {review.requiresMemberConsent
                    ? "The host and existing co-rider must agree before you can join."
                    : "The host must approve your request."}
                </ReviewNote>
                <ReviewNote icon="shield">
                  Sending shares your pickup and destination with the ride’s members.
                  Your request lasts up to two minutes.
                </ReviewNote>
              </div>
            </>
          )}
          {message && <Status error>{message}</Status>}
          {!uncertain && expiredWindow}
          {!uncertain && live && review !== "create" && stale && (
            <div className="match-problem">
              <Status error>This match has expired. Search again to see current rides.</Status>
              <Button type="button" disabled={searchLocked} onClick={handleSearch}>Search again</Button>
            </div>
          )}
          <div className="match-review-actions">
            {(uncertain || busy === "create" || busy === "join" || (live && (review === "create" || !stale))) && (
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
            )}
            {!uncertain ? (
              <Button
                type="button"
                emphasis="outline"
                intent="neutral"
                disabled={!!busy}
                onClick={handleKeepReviewing}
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
