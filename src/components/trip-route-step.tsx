"use client"
import type { PlaceCaption } from "./location-editor"
import { PlaceCredits } from "./place-credits"
import { useEffect, useId, useRef, useState } from "react"
import {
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
} from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { RiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { tripFromDraft } from "../lib/trip"
import { routeDisplay } from "../lib/route-display"
import { deviceTimeZone } from "../lib/time-zone"
import { TripContextMap } from "./trip-context-map"
import { LiveMatches } from "./live-matches"
import { Disclosure } from "./workspace-ui"
import { TripDetails } from "./trip-details"
import { SchedulePublish } from "./schedule-publish"
import { Button, focusFormErrors, Status } from "./ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"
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
const SEAT_OPTIONS = [1, 2] as const
const LUGGAGE_OPTIONS = ["No bags", "Cabin bag", "One suitcase", "Suitcase + bag", "Two suitcases"] as const
const LEAVE_PRESETS = [10, 15, 20, 25, 30] as const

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
  onOpenRides,
  onConfirmed,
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
  onOpenRides: (poolId?: string) => void
  onConfirmed: () => Promise<void>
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
  const [ask, setAsk] = useState<Ask>("when")
  const [phase, setPhase] = useState<"asks" | "matches" | "scheduled">("asks")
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
    setPhase("asks")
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
          const label = response.results[0]?.label?.trim()
          if (!label) return
          const clipped = label.slice(0, 200)
          setResolvedLabels((prior) => ({ ...prior, [kind]: { label: clipped, credits: response.attributionHtml } }))
        } catch {
          /* Keep map usable if reverse naming fails. */
        }
      }),
    )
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
    next.kind = startMs - Date.now() > 30 * 60_000 ? "SCHEDULED" : "LIVE"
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
    if (phase !== "asks" || !active) return
    const heading = setup.current?.querySelector<HTMLElement>(".ride-ask-heading")
    if (heading && (ask !== "when" || settings.kind === "SCHEDULED")) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
      const main = heading.closest(".rider-app-main")
      const footer = heading.closest(".trip-review-panel")?.querySelector(".ride-ask-footer")
      if (main && footer) {
        // Keep the whole question in view when space permits. On very short
        // screens, prioritise the question over its submit button.
        const viewport = main.getBoundingClientRect()
        const overflow = footer.getBoundingClientRect().bottom - viewport.bottom
        const limit = heading.getBoundingClientRect().top - viewport.top - 12
        const top = main.scrollTop + Math.min(overflow, limit)
        main.scrollTo({ top: Math.max(0, top), behavior: "instant" })
      } else heading.scrollIntoView({ block: "start", behavior: "instant" })
    }
  }, [ask, phase, active, settings.kind])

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
      setAsk("people")
      return
    }
    setAsk(ASKS[Math.max(askIndex - 1, 0)]!)
  }

  const validateRideDetails = () => {
    if (!session.profile) return null
    const nextErrors = tripSettingsErrors(settings)
    if (settings.womenOnly && session.profile.gender !== "WOMAN")
      nextErrors.womenOnly =
        "Update your profile or choose another company preference."
    if (settings.verifiedOnly && !session.profile.contact_shared)
      nextErrors.verifiedOnly = "Turn off the unavailable phone preference before continuing."
    if (settings.menOnly)
      nextErrors.menOnly =
        "Men-only matching is unavailable. Choose Anyone or Women only."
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
    if (stop.source === "BROWSER") return "Current location"
    if (stop.point) return `${stop.point.lat.toFixed(5)}, ${stop.point.lng.toFixed(5)}`
    return "Not set"
  }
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
  const scheduleTime = phase === "asks" && ask === "when" && settings.kind === "SCHEDULED"

  useEffect(() => {
    if (!active || ask !== "when" || actionsDisabled || settings.kind === "SCHEDULED") return
    if (settings.departureStart) return
    applyLeaveInMinutes(10)
    // Default once when the leave-time step opens empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ask, actionsDisabled, settings.departureStart, zone])

  return (
    <div data-question={phase === "asks" ? ask : undefined} className={cn("trip-review", phase === "matches" && "trip-review--matches", phase === "scheduled" && "trip-review--scheduled", scheduleTime && "trip-review--schedule-time")}>
      {(phase !== "asks" || scheduleTime) && (
        <p className="match-route-summary">
          <span><span>From</span>{stopLabel("pickup")}</span>
          <span><span>To</span>{stopLabel("drop")}</span>
        </p>
      )}
      {phase === "asks" && !scheduleTime && (data.pickup.point && data.drop.point ? (
        <TripContextMap
          compact={ask !== "when"}
          config={config}
          pickup={{ point: data.pickup.point, label: stopLabel("pickup") }}
          drop={{ point: data.drop.point, label: stopLabel("drop") }}
          {...(routeGeometry ? { geometry: routeGeometry } : {})}
          onEdit={edit}
        />
      ) : (
        <p className="map-fallback">
          Set a destination and a pickup before confirming the ride.
        </p>
      ))}
      <PlaceCredits html={Array.from(new Set([
        ...((captions.pickup ?? resolvedLabels.pickup)?.credits ?? []),
        ...((captions.drop ?? resolvedLabels.drop)?.credits ?? []),
      ]))} />
      <div className="trip-review-panel">
        <div className="trip-review-sheet">
          {phase === "matches" && matchTrip ? (
            <LiveMatches
              trip={matchTrip}
              timeZone={zone}
              session={session}
              active={active && !created && (!conflict || commandPending)}
              onPendingChange={onPendingChange}
              autoSearch
              variant="planner"
              onOpenRides={onOpenRides}
              onCreateRide={createRideFromTrip}
              onCreated={onConfirmed}
            />
          ) : null}
          {phase === "scheduled" && (() => {
            try {
              const trip = tripFromDraft(data)
              return <SchedulePublish
                details={{ trip, flightNumber: settings.flightNumber?.trim() || null }}
                timeZone={zone}
                session={session}
                active={active && (!conflict || commandPending)}
                onPendingChange={onPendingChange}
                onPublished={() => void onConfirmed()}
                onOpenRides={() => onOpenRides()}
              />
            } catch {
              return <Status error>Confirm both pins and a pickup window, then go back to continue.</Status>
            }
          })()}
          {phase === "asks" ? (
          <div className="ride-ask" aria-live="polite" ref={setup}>
            {ask === "when" && !scheduleTime && (
              <div className="route-estimate">
                {preview ? <>
                  <p>{(preview.route.distanceM / 1000).toFixed(1)} km · about {Math.ceil(preview.route.durationS / 60)} min without traffic</p>
                  {preview.route.waypoints.map((point, i) => point.distanceM > preview.snapWarningM ? (
                    <Status key={i}>The road is {Math.round(point.distanceM)} m from your {i === 0 ? "pickup" : "destination"} pin. Check access and edit the pin if needed.</Status>
                  ) : null)}
                </> : previewError ? (
                  <Status error>{previewError} The line only connects your pins. <Button type="button" emphasis="outline" onClick={() => setAttempt(n => n + 1)}>Retry route</Button></Status>
                ) : <p role="status">Checking the driving route…</p>}
              </div>
            )}
            {ask === "when" && (
              <fieldset disabled={actionsDisabled} className="ride-ask-when">
                <legend className="ride-ask-heading">
                  <span>When are you leaving?</span>
                  <span className="ride-ask-progress">
                    {askIndex + 1} of {ASKS.length}
                  </span>
                </legend>
                {settings.kind === "SCHEDULED" && session.profile ? (
                  <>
                    <TripDetails
                      value={settings}
                      onChange={next => {
                        if (Object.keys(errors).length) setErrors(tripSettingsErrors(next))
                        update(next)
                      }}
                      disabled={actionsDisabled}
                      errors={errors}
                      profile={session.profile}
                      timingOnly
                    />
                    <Button type="button" emphasis="outline" onClick={() => applyLeaveInMinutes(10)}>
                      Switch to a live ride
                    </Button>
                  </>
                ) : (
                  <Select
                    value={
                      leaveMinutes === "saved"
                        ? "saved"
                        : String(leaveMinutes)
                    }
                    disabled={actionsDisabled}
                    onValueChange={(value) => {
                      if (value === "scheduled") {
                        setExactTime(Date.now() + 60 * 60_000)
                      } else {
                        applyLeaveInMinutes(Number(value))
                      }
                    }}
                  >
                    <SelectTrigger
                      id={timeField}
                      className="font-semibold"
                      aria-label="Leave in how many minutes"
                      aria-invalid={!!leaveError}
                      aria-describedby={
                        leaveError ? `${timeField}-error` : undefined
                      }
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {leaveMinutes === "saved" ? (
                        <SelectItem value="saved" disabled>
                          Saved time ·{" "}
                          {settings.departureStart.replace("T", " ")}
                        </SelectItem>
                      ) : null}
                      {LEAVE_PRESETS.map((minutes) => (
                        <SelectItem key={minutes} value={String(minutes)}>
                          {minutes} minutes
                        </SelectItem>
                      ))}
                      <SelectItem value="scheduled">Schedule for later</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {!scheduleTime && leaveError ? (
                  <p
                    id={`${timeField}-error`}
                    className="field-help"
                    data-error="true"
                  >
                    {leaveError}
                  </p>
                ) : null}
              </fieldset>
            )}
          {ask === "seats" && (
            <fieldset disabled={actionsDisabled}>
              <legend className="ride-ask-heading">
                <span>How many seats?</span>
                <span className="ride-ask-progress">
                  {askIndex + 1} of {ASKS.length}
                </span>
              </legend>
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
            <fieldset disabled={actionsDisabled}>
              <legend className="ride-ask-heading">
                <span>Any luggage?</span>
                <span className="ride-ask-progress">
                  {askIndex + 1} of {ASKS.length}
                </span>
              </legend>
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
            </fieldset>
          )}
          {ask === "people" && session.profile && (
            <fieldset disabled={actionsDisabled}>
              <legend className="ride-ask-heading">
                <span>Who can ride with you?</span>
                <span className="ride-ask-progress">
                  {askIndex + 1} of {ASKS.length}
                </span>
              </legend>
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
              <Disclosure title="Unavailable preferences" className="unavailable-preferences">
                {!womenAvailable && <p>Women-only rides are available to riders who identify as women in their profile.</p>}
                <p>Men-only matching is unavailable.</p>
                {!phoneAvailable && !settings.verifiedOnly && <p>Filtering by verified phone number is unavailable for your account.</p>}
              </Disclosure>
              {errors.womenOnly || errors.menOnly || errors.verifiedOnly ? (
                <Status error>{errors.womenOnly || errors.menOnly || errors.verifiedOnly}</Status>
              ) : null}
            </fieldset>
          )}
          {conflict && (
            <Status error>
              Review the saved draft conflict before confirming the ride.
            </Status>
          )}
          {message ? (
            <Status error={!created}>{message}</Status>
          ) : null}
          </div>
          ) : null}
          {phase === "matches" && !matchTrip ? (
            <Status error>
              Confirm both pins and a leave time, then go back to continue.
            </Status>
          ) : null}
          {phase === "matches" && message ? (
            <Status error={!created}>{message}</Status>
          ) : null}
        </div>
        <div className="ride-ask-footer" role="group" aria-label="Ride setup">
          {phase !== "asks" || askIndex > 0 ? (
            <Button
              type="button"
              emphasis="outline"
              disabled={busy || created || commandPending}
              onClick={handleBack}
            >
              Back
            </Button>
          ) : (
            <span className="ride-ask-footer-spacer" aria-hidden="true" />
          )}
          {phase !== "asks" ? (
            <span className="ride-ask-footer-spacer" aria-hidden="true" />
          ) : ask === "people" ? (
            <Button
              type="button"
              disabled={busy || created || conflict || session.state !== "ready"}
              onClick={handleFindMatches}
            >
              {settings.kind === "SCHEDULED" ? "Review schedule" : "Find matching rides"}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={busy || created || conflict || session.state !== "ready"}
              onClick={handleContinue}
            >
              Continue
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
