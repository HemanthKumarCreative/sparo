"use client"
import { CreditSkeleton, RouteEstimateSkeleton } from "./screen-skeletons"
import type { PlaceCaption } from "./location-editor"
import { PlaceCredits } from "./place-credits"
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import {
  defaultPolicy,
  departureInput,
  departureInstant,
  departureOccurrence,
  emptyTripSettings,
  tripSettingsErrors,
  tripTimeZone,
  type Point,
  type TripSettings,
  type TripDraftData,
  type TripRequestData,
  type RoutePreview,
  type ScheduleDetails,
} from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { RiderSession } from "../lib/use-rider-session"
import { ApiError, errorText } from "../lib/api"
import { tripFromDraft } from "../lib/trip"
import { routeDisplay } from "../lib/route-display"
import { deviceTimeZone } from "../lib/time-zone"
import { presetAt } from "../lib/departure-slots"
import { readableAddress, selectedStopLabel } from "../lib/place-label"
import { TripContextMap } from "./trip-context-map"
import { LiveMatches } from "./live-matches"
import { Icon } from "./workspace-ui"
import { RideAskSheet } from "./ride-ask-sheet"
import { FlightNumberField, TripDetails } from "./trip-details"
import { SchedulePublish, type ScheduleEdit, type ScheduleReturn } from "./schedule-publish"
import { companyLabel, LUGGAGE_OPTIONS, luggageLabel, seatsLabel } from "../lib/schedule-review"
import { Button, focusFormErrors, Status } from "./ui"
import { createId } from "@/lib/id"
import { cn } from "@/lib/utils"

/** Build a preview trip for road geometry only (leave-time must stay live-valid). */
const tripForMapPreview = (
  data: TripDraftData,
  zone: string,
): TripRequestData | null => {
  if (
    !data.pickup.point ||
    !data.pickup.confirmedAt ||
    !data.drop.point ||
    !data.drop.confirmedAt
  )
    return null
  const settings = data.settings ?? emptyTripSettings(zone)
  // Preview routing ignores the rider's chosen leave window. Using the real
  // scheduled time fails liveDepartureValid and falls back to a straight line.
  const start = Date.now() + 5 * 60_000
  const end = start + 15 * 60_000
  const seatsNeeded = settings.seatsNeeded === 2 ? 2 : 1
  const luggageUnits = Number(settings.luggageUnits)
  return {
    pickup: {
      ...data.pickup.point,
      label: data.pickup.landmark.trim() || "Confirmed pickup",
    },
    drop: {
      ...data.drop.point,
      label: data.drop.landmark.trim() || "Confirmed destination",
    },
    departureWindow: {
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    },
    seatsNeeded,
    luggageUnits: Number.isFinite(luggageUnits) && luggageUnits >= 0 ? luggageUnits : 1,
    womenOnly: false,
    verifiedOnly: false,
  }
}

type Ask = "when" | "seats" | "bags" | "people"

const ASKS: Ask[] = ["when", "seats", "bags", "people"]
const ASK_TITLES: Record<Ask, string> = {
  when: "When are you leaving?",
  seats: "How many seats?",
  bags: "Any luggage?",
  people: "Who can ride with you?",
}
const SEAT_OPTIONS = [1, 2] as const

type DetailEdit = Exclude<ScheduleEdit, "pickup" | "drop">
type SettingErrors = Partial<Record<keyof TripSettings, string>>
const EDIT_FIELDS: Record<DetailEdit, (keyof TripSettings)[]> = {
  when: ["timeZone", "departureStart", "departureEnd"],
  seats: ["seatsNeeded"],
  bags: ["luggageUnits"],
  people: ["womenOnly", "menOnly", "verifiedOnly"],
  flight: ["flightNumber"],
}
const EDIT_NAMES: Record<DetailEdit, string> = {
  when: "pickup time",
  seats: "seats",
  bags: "luggage",
  people: "co-rider preference",
  flight: "flight number",
}
/** Each direct edit answers only for its own fields. */
const onlyFields = (errors: SettingErrors, target: DetailEdit): SettingErrors =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => EDIT_FIELDS[target].includes(key as keyof TripSettings)))
const LEAVE_PRESETS = [10, 15, 20, 25, 30, 45] as const

const leaveMinutesFromSettings = (
  departureStart: string,
  zone: string,
  now = Date.now(),
) => {
  if (!departureStart) return 10
  const startIso = departureInstant(departureStart, zone)
  if (!startIso) return "saved"
  const minutes = Math.round((Date.parse(startIso) - now) / 60_000)
  const match = LEAVE_PRESETS.find((value) => Math.abs(value - minutes) <= 1)
  return match ?? "saved"
}

// Departure inputs are wall-clock times in the pickup zone.
const readableLeave = (value: string) => {
  if (!value) return "Not set"
  const time = new Date(`${value}Z`)
  if (Number.isNaN(time.getTime())) return value.replace("T", " ")
  return time.toLocaleString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
}

export function TripRouteStep({
  data,
  captions,
  update,
  commandPending,
  onPendingChange,
  session,
  config,
  active,
  edit,
  conflict,
  draftNotice,
  onOpenRides,
  onConfirmed,
  editStop,
  returnTo = null,
  draftActions,
  onReviewChange,
  onMatchesChange,
}: {
  data: TripDraftData
  captions: { pickup?: PlaceCaption; drop?: PlaceCaption }
  update: (settings: TripSettings) => void
  commandPending: boolean
  onPendingChange: (pending: boolean) => void
  session: RiderSession
  config: MapConfig | null
  active: boolean
  edit: (kind: "pickup" | "drop") => void
  conflict: boolean
  draftNotice?: ReactNode
  onOpenRides: (poolId?: string) => void
  onConfirmed: () => Promise<void>
  editStop: (place: ScheduleReturn & { target: "pickup" | "drop" }) => void
  /** Set when coming back from a stop edit. */
  returnTo?: ScheduleReturn | null
  draftActions?: ReactNode
  onReviewChange?: (reviewing: boolean) => void
  onMatchesChange?: (matches: boolean) => void
}) {
  const [initialZone] = useState(deviceTimeZone)
  const settings = data.settings ?? emptyTripSettings(initialZone)
  const zone = tripTimeZone(settings)
  const request = useRef<AbortController | null>(null)
  const previewRequest = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const timeField = useId()
  const [errors, setErrors] = useState<
    Partial<Record<keyof TripSettings, string>>
  >({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(false)
  const [resumed] = useState(() => (returnTo && settings.kind === "SCHEDULED" ? returnTo : null))
  const [ask, setAsk] = useState<Ask>(resumed ? "people" : "when")
  const [sheetOpen, setSheetOpen] = useState(!resumed)
  const reopen = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const [phase, setPhase] = useState<"asks" | "matches" | "scheduled">(resumed ? "scheduled" : "asks")
  const [editing, setEditing] = useState<{ target: DetailEdit; before: TripSettings; details: ScheduleDetails } | null>(null)
  const [notice, setNotice] = useState("")
  const [previewCode, setPreviewCode] = useState("")
  const [preview, setPreview] = useState<RoutePreview | null>(null)
  const [previewError, setPreviewError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const setup = useRef<HTMLDivElement>(null)
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(
    null,
  )
  const [resolvedLabels, setResolvedLabels] = useState<{
    pickup?: PlaceCaption
    drop?: PlaceCaption
  }>({})
  const [namedKey, setNamedKey] = useState("")
  const askIndex = ASKS.indexOf(ask)
  const pickupDropKey = [
    data.pickup.point?.lat,
    data.pickup.point?.lng,
    data.pickup.confirmedAt,
    data.drop.point?.lat,
    data.drop.point?.lng,
    data.drop.confirmedAt,
  ].join(":")
  // Labels / reverse-geocode patches must not kick the rider out of matches
  // mid-search (that aborted /api/routes/search after OPTIONS only).
  const tripIdentity = [
    pickupDropKey,
    zone,
    settings.departureStartOccurrence,
    settings.departureEndOccurrence,
    settings.departureStart,
    settings.departureEnd,
    settings.seatsNeeded,
    settings.luggageUnits,
    settings.womenOnly,
    settings.menOnly,
    settings.verifiedOnly,
    settings.kind,
  ].join(":")

  useLayoutEffect(() => {
    onReviewChange?.(phase === "scheduled")
    return () => onReviewChange?.(false)
  }, [phase, onReviewChange])

  useLayoutEffect(() => {
    onMatchesChange?.(phase === "matches")
    return () => onMatchesChange?.(false)
  }, [phase, onMatchesChange])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      request.current?.abort()
      previewRequest.current?.abort()
    }
  }, [])

  useEffect(() => {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setMessage("")
    setCreated(false)
    // Direct edits stay on the scheduled review.
    setPhase((current) =>
      current === "scheduled" && session.state === "ready" && settings.kind === "SCHEDULED" ? current : "asks")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripIdentity, session.state])

  useEffect(() => {
    if (!active) {
      request.current?.abort()
      request.current = null
      setBusy(false)
    }
  }, [active])

  useEffect(() => {
    previewRequest.current?.abort()
    previewRequest.current = null
    setPreview(null)
    setPreviewError("")
    setRouteGeometry(null)
    if (
      !active ||
      session.state !== "ready" ||
      conflict ||
      !data.pickup.point ||
      !data.drop.point
    ) {
      setRouteGeometry(null)
      return
    }
    const trip = tripForMapPreview(data, zone)
    if (!trip) {
      setRouteGeometry(null)
      return
    }
    const controller = new AbortController()
    previewRequest.current = controller
    void session.api
      .previewRoute(trip, controller.signal)
      .then((preview) => {
        if (controller.signal.aborted || !mounted.current) return
        setPreview(preview)
        setRouteGeometry(routeDisplay(preview.route, {
          pickup: data.pickup.point, drop: data.drop.point,
        }).geometry)
      })
      .catch((error) => {
        if (controller.signal.aborted || !mounted.current) return
        session.fail(error)
        setPreviewError(errorText(error))
        setPreviewCode(error instanceof ApiError ? error.code : "")
      })
      .finally(() => {
        if (previewRequest.current === controller)
          previewRequest.current = null
      })
    return () => {
      controller.abort()
      if (previewRequest.current === controller)
        previewRequest.current = null
    }
    // Intentionally keyed on pin confirmation, not every settings keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, session.state, session.api, conflict, pickupDropKey, zone, attempt])

  useEffect(() => {
    setResolvedLabels({})
    setNamedKey("")
    if (!active || session.state !== "ready") return
    const stops = (
      [
        ["pickup", data.pickup],
        ["drop", data.drop],
      ] as const
    ).filter(([kind, stop]) => stop.point && !stop.landmark.trim() && !captions[kind])
    if (!stops.length) return
    const controller = new AbortController()
    void Promise.all(
      stops.map(async ([kind, stop]) => {
        try {
          const response = await session.api.reversePlace(
            stop.point!,
            controller.signal,
          )
          if (controller.signal.aborted) return
          const label = response.results.map((place) => readableAddress(place.label)).find(Boolean)
          if (!label) return
          const clipped = label.slice(0, 200)
          setResolvedLabels((prior) => ({ ...prior, [kind]: { label: clipped, credits: response.attributionHtml } }))
        } catch {
          /* Keep map usable if reverse naming fails. */
        }
      }),
    ).then(() => {
      if (!controller.signal.aborted) setNamedKey(pickupDropKey)
    })
    return () => controller.abort()
    // Nearby names are only used for display.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, session.state, session.api, pickupDropKey, captions])

  const setExactTime = (startMs: number) => {
    const value = departureInput(startMs, zone)
    const next: TripSettings = {
      ...settings,
      departureStart: value,
      departureEnd: "",
      kind: "LIVE",
    }
    delete next.departureStartOccurrence
    delete next.departureEndOccurrence
    const endMs = startMs + 15 * 60_000
    next.departureEnd = departureInput(endMs, zone)
    next.kind = startMs - Date.now() > defaultPolicy.liveLeadSeconds * 1000 ? "SCHEDULED" : "LIVE"
    const first = departureOccurrence(startMs, zone)
    const last = departureOccurrence(endMs, zone)
    if (first) next.departureStartOccurrence = first
    if (last) next.departureEndOccurrence = last
    setErrors({})
    setMessage("")
    update(next)
  }

  const applyLeaveInMinutes = (minutes: number) => {
    const start = Date.now() + minutes * 60_000
    setExactTime(start)
  }

  useEffect(() => {
    if (sheetOpen || !restoreFocus.current) return
    restoreFocus.current = false
    reopen.current?.focus({ preventScroll: true })
  }, [sheetOpen])

  const results = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The sheet took focus with it, so hand focus to the results.
    if (phase !== "asks" && document.activeElement === document.body) results.current?.focus({ preventScroll: true })
  }, [phase])

  const openSheet = (next: Ask = ask) => {
    setAsk(next)
    setSheetOpen(true)
  }
  const handleCloseSheet = () => {
    if (editing) {
      handleDismissEdit()
      return
    }
    restoreFocus.current = true
    setSheetOpen(false)
  }

  const handleContinue = () => {
    if (ask === "when") {
      const nextErrors = tripSettingsErrors({
        ...settings,
        kind: settings.kind ?? "LIVE",
      })
      if (nextErrors.departureStart || nextErrors.departureEnd || nextErrors.timeZone || nextErrors.flightNumber) {
        setErrors(nextErrors)
        setMessage("")
        focusFormErrors(setup.current)
        return
      }
    }
    setErrors({})
    setMessage("")
    setAsk(ASKS[Math.min(askIndex + 1, ASKS.length - 1)]!)
  }

  const handleBack = () => {
    setMessage("")
    if (phase !== "asks") {
      setPhase("asks")
      openSheet("people")
      return
    }
    setAsk(ASKS[Math.max(askIndex - 1, 0)]!)
  }

  const handleChangeTime = () => {
    setMessage("")
    setPhase("asks")
    openSheet("when")
  }

  const rideErrors = (candidate: TripSettings): SettingErrors => {
    const nextErrors = tripSettingsErrors(candidate)
    if (candidate.womenOnly && session.profile?.gender !== "WOMAN")
      nextErrors.womenOnly =
        "Update your profile or choose another company preference."
    if (candidate.verifiedOnly && !session.profile?.contact_shared)
      nextErrors.verifiedOnly = "Turn off the unavailable phone preference before continuing."
    if (candidate.menOnly)
      nextErrors.menOnly =
        "Men-only matching is unavailable. Choose Anyone or Women only."
    return nextErrors
  }

  const validateRideDetails = () => {
    if (!session.profile) return null
    const nextErrors = rideErrors(settings)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      if (nextErrors.departureStart || nextErrors.departureEnd || nextErrors.timeZone || nextErrors.flightNumber) setAsk("when")
      else if (nextErrors.luggageUnits) setAsk("bags")
      else if (nextErrors.womenOnly || nextErrors.menOnly || nextErrors.verifiedOnly) setAsk("people")
      setMessage("Check the highlighted ride details.")
      return null
    }
    if (!data.pickup.confirmedAt || !data.drop.confirmedAt) {
      setMessage("Set both pickup and destination before confirming.")
      return null
    }
    try {
      return tripFromDraft(data)
    } catch {
      setMessage("Confirm both pins and a leave time first.")
      return null
    }
  }

  const handleFindMatches = () => {
    if (
      session.state !== "ready" ||
      !session.profile ||
      conflict ||
      created ||
      phase !== "asks"
    )
      return
    const trip = validateRideDetails()
    if (!trip) return
    setMessage("")
    setPhase(settings.kind === "SCHEDULED" ? "scheduled" : "matches")
  }

  const scheduleDetails = (): ScheduleDetails | null => {
    try {
      return { trip: tripFromDraft(data), flightNumber: settings.flightNumber?.trim() || null }
    } catch {
      return null
    }
  }

  const handleEdit = (target: ScheduleEdit, scrollTop: number) => {
    if (commandPending || blocked) return
    if (target === "pickup" || target === "drop") {
      editStop({ target, scrollTop })
      return
    }
    const details = scheduleDetails()
    if (!details) return
    setNotice("")
    setMessage("")
    // An expired time explains itself as soon as its editor opens.
    setErrors(target === "when" ? onlyFields(rideErrors(settings), target) : {})
    setEditing({ target, before: settings, details })
    setAsk(target === "flight" ? "when" : target)
  }

  const finishEdit = () => {
    setErrors({})
    setMessage("")
    setEditing(null)
    setAsk("people")
  }

  const handleDoneEdit = () => {
    if (!editing) return
    const nextErrors = onlyFields(rideErrors(settings), editing.target)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      focusFormErrors(setup.current)
      return
    }
    finishEdit()
  }

  const handleDismissEdit = () => {
    if (!editing) return
    const { target, before } = editing
    const changed = JSON.stringify(before) !== JSON.stringify(settings)
    if (changed && Object.keys(onlyFields(rideErrors(settings), target)).length) {
      update(before)
      setNotice(`Your ${EDIT_NAMES[target]} change wasn’t saved. The previous value is kept.`)
    }
    finishEdit()
  }

  const handleSwitchToLive = () => {
    if (editing) {
      setEditing(null)
      setPhase("asks")
      openSheet("when")
    }
    applyLeaveInMinutes(10)
  }

  const createRideFromTrip = async (
    requestTrip: TripRequestData,
    key: string,
    signal: AbortSignal,
  ) => {
    await session.api.previewRoute(requestTrip, signal)
    const result = await session.api.createPool(requestTrip, key, signal)
    session.publish({
      ...session.profile!,
      pool_id: result.poolId,
    })
    setCreated(true)
    setMessage("Your ride was created.")
    return result
  }

  let matchTrip: TripRequestData | null = null
  if (phase === "matches") {
    try {
      matchTrip = tripFromDraft(data)
    } catch {
      matchTrip = null
    }
  }

  const stopLabel = (kind: "pickup" | "drop") => {
    const stop = data[kind]
    const named = (
      stop.landmark ||
      captions[kind]?.label ||
      resolvedLabels[kind]?.label ||
      ""
    ).trim()
    if (named) return named
    if (stop.point) return selectedStopLabel(kind, stop.source)
    return "Not set"
  }
  const stopPending = (kind: "pickup" | "drop") =>
    active && session.state === "ready" && namedKey !== pickupDropKey && !!data[kind].point &&
    !data[kind].landmark.trim() && !captions[kind] && !resolvedLabels[kind]
  const credits = Array.from(new Set([
    ...((captions.pickup ?? resolvedLabels.pickup)?.credits ?? []),
    ...((captions.drop ?? resolvedLabels.drop)?.credits ?? []),
  ]))
  const company =
    settings.womenOnly ? "women" : settings.menOnly ? "men" : "anyone"
  const womenAvailable = session.profile?.gender === "WOMAN"
  const phoneAvailable = !!session.profile?.contact_shared
  const actionsDisabled =
    session.state !== "ready" || conflict || !session.profile || created
  const leaveMinutes = leaveMinutesFromSettings(
    settings.departureStart,
    zone,
  )
  const leaveError = errors.departureStart || errors.departureEnd || ""
  const editingFlight = editing?.target === "flight"
  const scheduleTime = (phase === "asks" || editing?.target === "when") && ask === "when" && settings.kind === "SCHEDULED"
  const blocked = busy || created || conflict || session.state !== "ready"
  const showSheet = ((phase === "asks" && sheetOpen) || (phase === "scheduled" && !!editing)) && active && !conflict && session.state === "ready"
  const savedLeave = readableLeave(settings.departureStart)
  const summary: [Ask, string, string][] = [
    ["when", "Leaving", settings.kind !== "SCHEDULED" && leaveMinutes !== "saved" ? `In ${leaveMinutes} min` : savedLeave],
    ["seats", "Seats", seatsLabel(settings.seatsNeeded)],
    ["bags", "Luggage", luggageLabel(settings.luggageUnits)],
    ["people", "Co-riders", companyLabel(settings)],
  ]
  const submitLabel = settings.kind === "SCHEDULED" ? "Review schedule" : "Find matching rides"
  const routeWarnings = preview
    ? preview.route.waypoints.flatMap((point, i) => point.distanceM > preview.snapWarningM ? [
        <Status key={i}>The road is {Math.round(point.distanceM)} m from your {i === 0 ? "pickup" : "destination"} pin. Check access and edit the pin if needed.</Status>,
      ] : [])
    : []
  const routeError = !preview && previewError
    ? <Status error>{previewError} The line only connects your pins. <Button type="button" emphasis="outline" onClick={() => setAttempt(n => n + 1)}>Retry route</Button></Status>
    : null

  useEffect(() => {
    if (!active || ask !== "when" || actionsDisabled || settings.kind === "SCHEDULED") return
    if (settings.departureStart) return
    applyLeaveInMinutes(10)
    // Default once when the leave-time step opens empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ask, actionsDisabled, settings.departureStart, zone])

  // The page behind an open editor keeps showing the values from before it.
  const reviewDetails = phase === "scheduled" ? (editing?.details ?? scheduleDetails()) : null
  const creditLine = !credits.length && (stopPending("pickup") || stopPending("drop"))
    ? <CreditSkeleton />
    : <PlaceCredits html={credits} />

  return (
    <div className={cn("trip-review", `trip-review--${phase}`)}>
      {phase === "asks" && (data.pickup.point && data.drop.point ? (
        <TripContextMap
          config={config}
          pickup={{ point: data.pickup.point, label: stopLabel("pickup"), pending: stopPending("pickup") }}
          drop={{ point: data.drop.point, label: stopLabel("drop"), pending: stopPending("drop") }}
          {...(routeGeometry ? { geometry: routeGeometry } : {})}
          onEdit={edit}
        />
      ) : (
        <p className="map-fallback">
          Set a destination and a pickup before confirming the ride.
        </p>
      ))}
      {phase === "asks" && creditLine}
      {reviewDetails ? (
        <SchedulePublish
          details={reviewDetails}
          timeZone={editing ? tripTimeZone(editing.before) : zone}
          session={session}
          active={active && (!conflict || commandPending)}
          stops={{
            pickup: { label: stopLabel("pickup"), pending: stopPending("pickup") },
            drop: { label: stopLabel("drop"), pending: stopPending("drop") },
          }}
          credits={credits}
          preview={preview}
          previewError={previewError ? { code: previewCode, message: previewError } : null}
          previewPending={!conflict && session.state === "ready"}
          returnTo={resumed}
          editing={!!editing}
          notice={notice}
          draftActions={draftActions}
          onRetryPreview={() => setAttempt(n => n + 1)}
          onEdit={handleEdit}
          onBack={() => {
            setNotice("")
            handleBack()
          }}
          onPendingChange={onPendingChange}
          onPublished={() => void onConfirmed()}
          onOpenRides={() => onOpenRides()}
        />
      ) : phase === "asks" ? (
        <div className="ride-summary">
          <div className="route-estimate">
            {preview ? (
              <p>{(preview.route.distanceM / 1000).toFixed(1)} km · about {Math.ceil(preview.route.durationS / 60)} min without traffic</p>
            ) : !previewError && !conflict && session.state === "ready" && data.pickup.point && data.drop.point && <RouteEstimateSkeleton />}
            {routeWarnings}
            {!showSheet && routeError}
          </div>
          <ul className="ride-summary-list" aria-label="Ride details">
            {summary.map(([key, name, value]) => (
              <li key={key}>
                <button type="button" className="ride-summary-row" disabled={actionsDisabled} onClick={() => openSheet(key)}>
                  <span>{name}</span>
                  <strong>{value}</strong>
                  <Icon name="pencil" size="sm" />
                </button>
              </li>
            ))}
          </ul>
          {conflict && (
            <Status error>
              Review the saved draft conflict before confirming the ride.
            </Status>
          )}
          <Button ref={reopen} type="button" className="ride-summary-action" disabled={blocked} onClick={() => openSheet()}>
            Continue planning
          </Button>
        </div>
      ) : (
      <div className="trip-review-panel">
        <div ref={results} tabIndex={-1} className="trip-review-sheet">
          {phase === "matches" && matchTrip ? (
            <LiveMatches
              trip={matchTrip}
              timeZone={zone}
              session={session}
              active={active && !created && (!conflict || commandPending)}
              onPendingChange={onPendingChange}
              autoSearch
              variant="planner"
              back={(
                <Button
                  type="button"
                  emphasis="ghost"
                  intent="neutral"
                  className="live-matches-back"
                  aria-label="Back to ride setup"
                  disabled={busy || created || commandPending}
                  onClick={handleBack}
                >
                  <Icon name="arrowLeft" size="md" />
                </Button>
              )}
              actions={draftActions}
              context={(
                <div className="match-trip-strip">
                  <p className="match-route-summary">
                    <span><span>From</span>{stopLabel("pickup")}</span>
                    <span><span>To</span>{stopLabel("drop")}</span>
                  </p>
                  <p className="match-trip-facts">
                    {summary.map(([, , value]) => value).join(" · ")}
                  </p>
                  {creditLine}
                </div>
              )}
              onChangeTime={handleChangeTime}
              onOpenRides={onOpenRides}
              onCreateRide={createRideFromTrip}
              onCreated={onConfirmed}
            />
          ) : null}
          {phase === "scheduled" ? (
            <>
              <Status error>Confirm both pins and a pickup window, then go back to continue.</Status>
              {draftActions}
            </>
          ) : null}
          {phase === "matches" && !matchTrip ? (
            <>
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                className="live-matches-back"
                aria-label="Back to ride setup"
                onClick={handleBack}
              >
                <Icon name="arrowLeft" size="md" />
              </Button>
              <Status error>
                Confirm both pins and a leave time, then go back to continue.
              </Status>
            </>
          ) : null}
          {phase === "matches" && message ? (
            <Status error={!created}>{message}</Status>
          ) : null}
        </div>
      </div>
      )}
      {showSheet && (
        <RideAskSheet
          title={editingFlight ? (editing?.details.flightNumber ? "Edit your flight" : "Add your flight") : ASK_TITLES[ask]}
          step={editing ? undefined : askIndex + 1}
          total={editing ? undefined : ASKS.length}
          question={editingFlight ? "flight" : scheduleTime ? "schedule" : ask}
          bodyRef={setup}
          onClose={handleCloseSheet}
          footer={editing ? (
            <Button type="button" disabled={blocked} onClick={handleDoneEdit}>Done</Button>
          ) : <>
            {askIndex > 0 && (
              <Button type="button" emphasis="outline" disabled={busy || created || commandPending} onClick={handleBack}>
                Back
              </Button>
            )}
            {ask === "people" ? (
              <Button type="button" disabled={blocked} onClick={handleFindMatches}>{submitLabel}</Button>
            ) : (
              <Button type="button" disabled={blocked} onClick={handleContinue}>Continue</Button>
            )}
          </>}
        >
          {draftNotice}
          {ask === "when" && !scheduleTime && !editingFlight && routeError}
          {editingFlight && (
            <fieldset disabled={actionsDisabled} className="trip-details" aria-label="Flight">
              <FlightNumberField
                value={settings.flightNumber ?? ""}
                error={errors.flightNumber}
                onSubmit={handleDoneEdit}
                onChange={flightNumber => {
                  const next = { ...settings, flightNumber }
                  if (errors.flightNumber) setErrors(onlyFields(rideErrors(next), "flight"))
                  update(next)
                }}
              />
            </fieldset>
          )}
          {ask === "when" && !editingFlight && (
            <fieldset disabled={actionsDisabled} className="ride-ask-when" aria-label={ASK_TITLES.when}>
              {scheduleTime && session.profile ? (
                <>
                  <TripDetails
                    value={settings}
                    onChange={next => {
                      if (Object.keys(errors).length) setErrors(editing ? onlyFields(rideErrors(next), "when") : tripSettingsErrors(next))
                      update(next)
                    }}
                    disabled={actionsDisabled}
                    errors={errors}
                    profile={session.profile}
                    timingOnly
                    hideFlight={!!editing}
                  />
                  <Button type="button" emphasis="outline" intent="neutral" className="leave-choice-wide" onClick={handleSwitchToLive}>
                    <Icon name="arrowLeft" size="md" />
                    Switch to a live ride
                  </Button>
                </>
              ) : (
                <>
                  <div
                    className="ride-ask-choices leave-choices"
                    role="radiogroup"
                    aria-label="Leave in how many minutes"
                    aria-invalid={!!leaveError}
                    aria-describedby={leaveError ? `${timeField}-error` : undefined}
                    tabIndex={leaveError ? -1 : undefined}
                  >
                    {leaveMinutes === "saved" && settings.departureStart ? (
                      <label className="ride-ask-choice leave-choice-wide is-selected is-disabled">
                        <input type="radio" name="leave-in" checked disabled readOnly />
                        <strong>Saved time · {savedLeave}</strong>
                      </label>
                    ) : null}
                    {LEAVE_PRESETS.map((minutes) => (
                      <label
                        className={cn("ride-ask-choice ride-ask-tile", leaveMinutes === minutes && "is-selected")}
                        key={minutes}
                      >
                        <input
                          type="radio"
                          name="leave-in"
                          aria-label={`${minutes} minutes`}
                          checked={leaveMinutes === minutes}
                          onChange={() => applyLeaveInMinutes(minutes)}
                        />
                        <strong>{minutes}</strong>
                        <span>min</span>
                      </label>
                    ))}
                  </div>
                  <Button
                    type="button"
                    emphasis="outline"
                    intent="neutral"
                    className="leave-choice-wide"
                    onClick={() => setExactTime(presetAt(60))}
                  >
                    <Icon name="calendar" size="md" />
                    Schedule for later
                  </Button>
                  {leaveError ? (
                    <p id={`${timeField}-error`} className="field-help" data-error="true" role="alert">
                      {leaveError}
                    </p>
                  ) : null}
                </>
              )}
            </fieldset>
          )}
          {ask === "seats" && (
            <fieldset disabled={actionsDisabled} aria-label="How many seats?">
              <div
                className="ride-ask-choices ride-ask-grid-2"
                role="radiogroup"
                aria-label="Seats needed"
              >
                {SEAT_OPTIONS.map((seats) => (
                  <label
                    className={cn(
                      "ride-ask-choice ride-ask-tile",
                      settings.seatsNeeded === seats && "is-selected",
                    )}
                    key={seats}
                  >
                    <input
                      type="radio"
                      name="party-seats"
                      checked={settings.seatsNeeded === seats}
                      onChange={() =>
                        update({ ...settings, seatsNeeded: seats })
                      }
                    />
                    <strong aria-hidden="true">{seats}</strong>
                    <span>{seats === 1 ? "Just me" : "Me + 1"}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {ask === "bags" && (
            <fieldset disabled={actionsDisabled} aria-label="Any luggage?">
              <div
                className="ride-ask-choices luggage-choices"
                role="radiogroup"
                aria-label="Luggage units"
              >
                {LUGGAGE_OPTIONS.map((label, index) => {
                  const units = String(index)
                  return (
                  <label
                    className={cn(
                      "ride-ask-choice ride-ask-tile",
                      settings.luggageUnits === units && "is-selected",
                    )}
                    key={units}
                  >
                    <input
                      type="radio"
                      name="luggage"
                      checked={settings.luggageUnits === units}
                      onChange={() =>
                        update({ ...settings, luggageUnits: units })
                      }
                    />
                    <strong>{units}</strong>
                    <span>{label}</span>
                  </label>
                  )
                })}
              </div>
              {errors.luggageUnits ? <Status error>{errors.luggageUnits}</Status> : null}
            </fieldset>
          )}
          {ask === "people" && session.profile && (
            <fieldset disabled={actionsDisabled} aria-label="Who can ride with you?">
              <div
                className="ride-ask-choices"
                role="radiogroup"
                aria-label="Company preference"
              >
                {(
                  [
                    ["anyone", "Anyone", "All compatible riders"],
                    [
                      "women",
                      "Women only",
                      session.profile.gender === "WOMAN"
                        ? "Based on profiles people declare"
                        : "For riders who identify as women",
                    ],
                    [
                      "men",
                      "Men only",
                      "Unavailable for matching",
                    ],
                  ] as const
                ).map(([value, title, hint]) => {
                  const disabled =
                    (value === "women" && !womenAvailable) || value === "men"
                  if (disabled && company !== value) return null
                  return (
                    <label
                      className={cn(
                        "ride-ask-choice",
                        company === value && "is-selected",
                        disabled && "is-disabled",
                      )}
                      key={value}
                    >
                      <input
                        type="radio"
                        name="company"
                        checked={company === value}
                        disabled={disabled}
                        onChange={() =>
                          update({
                            ...settings,
                            womenOnly: value === "women",
                            menOnly: value === "men",
                          })
                        }
                      />
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </label>
                  )
                })}
              </div>
              {(phoneAvailable || settings.verifiedOnly) && (
                <>
                  <label className="radio-option ride-verification">
                    <input
                      type="checkbox"
                      checked={settings.verifiedOnly}
                      aria-describedby="planner-contact-preference-help"
                      onChange={(event) => update({ ...settings, verifiedOnly: event.target.checked })}
                    />
                    Only phone-verified riders
                  </label>
                  <p id="planner-contact-preference-help" className="field-help">
                    {phoneAvailable
                      ? "A verified phone doesn’t confirm a rider’s identity."
                      : "Turn this off to continue. Phone filtering is unavailable."}
                  </p>
                </>
              )}
              {errors.womenOnly || errors.menOnly || errors.verifiedOnly ? (
                <Status error>{errors.womenOnly || errors.menOnly || errors.verifiedOnly}</Status>
              ) : null}
            </fieldset>
          )}
          {message ? (
            <Status error={!created}>{message}</Status>
          ) : null}
        </RideAskSheet>
      )}
    </div>
  )
}
