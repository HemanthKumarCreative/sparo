"use client"
import { useEffect, useId, useRef, useState } from "react"
import {
  departureInput,
  departureInstant,
  departureOccurrence,
  emptyTripSettings,
  haversineM,
  tripSettingsErrors,
  tripTimeZone,
  type Point,
  type TripSettings,
  type TripDraftData,
  type TripRequestData,
  type LocationDraft,
} from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { ApiError } from "../lib/api"
import { tripFromDraft } from "../lib/trip"
import { routeDisplay } from "../lib/route-display"
import { deviceTimeZone } from "../lib/time-zone"
import { TripContextMap } from "./trip-context-map"
import { LiveMatches } from "./live-matches"
import { Button, Status } from "./ui"
import { createId } from "@/lib/id"
import { cn } from "@/lib/utils"

/** Move a draft pin onto the road snap returned by routing. */
const locationOnRoad = (stop: LocationDraft, snapped: Point): LocationDraft => {
  const now = new Date().toISOString()
  return {
    ...stop,
    point: snapped,
    latitude: String(snapped.lat),
    longitude: String(snapped.lng),
    source: "MAP",
    accuracyM: null,
    observedAt: stop.observedAt ?? now,
    confirmedAt: stop.confirmedAt ? now : null,
  }
}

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
const LUGGAGE_OPTIONS = ["1", "2", "3"] as const
const LEAVE_PRESETS = [10, 15, 20, 25, 30] as const

const leaveMinutesFromSettings = (
  departureStart: string,
  zone: string,
  now = Date.now(),
) => {
  if (!departureStart) return 10
  const startIso = departureInstant(departureStart, zone)
  if (!startIso) return 10
  const minutes = Math.round((Date.parse(startIso) - now) / 60_000)
  const match = LEAVE_PRESETS.find((value) => Math.abs(value - minutes) <= 1)
  return match ?? 10
}

export function TripRouteStep({
  data,
  update,
  patchStopLabel,
  snapStops,
  session,
  config,
  active,
  edit,
  conflict,
  onOpenRides,
  onConfirmed,
}: {
  data: TripDraftData
  update: (settings: TripSettings) => void
  patchStopLabel: (kind: "pickup" | "drop", label: string) => void
  snapStops: (next: {
    pickup?: LocationDraft
    drop?: LocationDraft
  }) => void
  session: ReturnType<typeof useRiderSession>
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
  const [phase, setPhase] = useState<"asks" | "matches">("asks")
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(
    null,
  )
  const [resolvedLabels, setResolvedLabels] = useState<{
    pickup?: string
    drop?: string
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
    settings.departureStart,
    settings.departureEnd,
    settings.seatsNeeded,
    settings.luggageUnits,
    settings.womenOnly,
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
        const [pickupWay, dropWay] = preview.route.waypoints
        const draftNow = dataRef.current
        const threshold = Math.max(preview.snapWarningM, 15)
        const next: { pickup?: LocationDraft; drop?: LocationDraft } = {}
        if (
          draftNow.pickup.point &&
          (pickupWay.distanceM > threshold ||
            haversineM(draftNow.pickup.point, pickupWay.snapped) > threshold)
        )
          next.pickup = locationOnRoad(draftNow.pickup, pickupWay.snapped)
        if (
          draftNow.drop.point &&
          (dropWay.distanceM > threshold ||
            haversineM(draftNow.drop.point, dropWay.snapped) > threshold)
        )
          next.drop = locationOnRoad(draftNow.drop, dropWay.snapped)
        if (next.pickup || next.drop) {
          snapStopsRef.current(next)
          // Geometry will refresh after the draft pins move.
          return
        }
        setRouteGeometry(
          routeDisplay(preview.route, {
            pickup: draftNow.pickup.point,
            drop: draftNow.drop.point,
          }).geometry,
        )
      })
      .catch((error) => {
        if (controller.signal.aborted || !mounted.current) return
        setRouteGeometry(null)
        if (error instanceof ApiError && error.status === 0) return
        // Keep the map usable with a straight fallback when routing rejects pins.
        if (
          error instanceof ApiError &&
          (error.code === "ROUTE_REVIEW_REQUIRED" ||
            error.code === "UNROUTABLE_PINS" ||
            error.code === "OUTSIDE_SERVICE_AREA" ||
            error.code === "ROUTING_UNAVAILABLE")
        )
          return
        console.warn("Route preview unavailable", error)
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
  }, [active, session.state, session.api, conflict, pickupDropKey, zone])

  const patchStopLabelRef = useRef(patchStopLabel)
  patchStopLabelRef.current = patchStopLabel
  const snapStopsRef = useRef(snapStops)
  snapStopsRef.current = snapStops
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => {
    setResolvedLabels({})
    if (!active || session.state !== "ready") return
    const stops = (
      [
        ["pickup", data.pickup],
        ["drop", data.drop],
      ] as const
    ).filter(([, stop]) => stop.point && !(stop.landmark || stop.query).trim())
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
          setResolvedLabels((prior) => ({ ...prior, [kind]: clipped }))
          patchStopLabelRef.current(kind, clipped)
        } catch {
          /* Keep map usable if reverse naming fails. */
        }
      }),
    )
    return () => controller.abort()
    // Resolve names when pins change; draft patches use a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, session.state, session.api, pickupDropKey])

  const setExactTime = (value: string) => {
    const next: TripSettings = {
      ...settings,
      departureStart: value,
      departureEnd: "",
      kind: "LIVE",
    }
    delete next.departureStartOccurrence
    delete next.departureEndOccurrence
    if (!value) {
      update(next)
      return
    }
    const startIso = departureInstant(value, zone)
    if (!startIso) {
      update(next)
      return
    }
    const startMs = Date.parse(startIso)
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
    setExactTime(departureInput(start, zone))
  }

  const handleContinue = () => {
    if (ask === "when") {
      const nextErrors = tripSettingsErrors({
        ...settings,
        kind: settings.kind ?? "LIVE",
      })
      if (nextErrors.departureStart || nextErrors.departureEnd) {
        setErrors(nextErrors)
        setMessage(
          nextErrors.departureStart ||
            nextErrors.departureEnd ||
            "Choose when you are leaving.",
        )
        return
      }
    }
    setMessage("")
    setAsk(ASKS[Math.min(askIndex + 1, ASKS.length - 1)]!)
  }

  const handleBack = () => {
    setMessage("")
    if (phase === "matches") {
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
    if (settings.menOnly && session.profile.gender !== "MAN")
      nextErrors.menOnly =
        "Update your profile or choose another company preference."
    if (settings.womenOnly && settings.menOnly)
      nextErrors.womenOnly = "Choose either women only or men only, not both."
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      if (nextErrors.departureStart || nextErrors.departureEnd) setAsk("when")
      else if (nextErrors.luggageUnits) setAsk("bags")
      else if (nextErrors.womenOnly || nextErrors.menOnly) setAsk("people")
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
      phase === "matches"
    )
      return
    const trip = validateRideDetails()
    if (!trip) return
    setMessage("")
    setPhase("matches")
  }

  const createRideFromTrip = async (
    requestTrip: TripRequestData,
    key: string,
    signal: AbortSignal,
  ) => {
    const preview = await session.api.previewRoute(requestTrip, signal)
    const [pickupWay, dropWay] = preview.route.waypoints
    const threshold = Math.max(preview.snapWarningM, 15)
    let roadTrip = requestTrip
    if (
      pickupWay.distanceM > threshold ||
      dropWay.distanceM > threshold
    ) {
      const draftNow = dataRef.current
      snapStopsRef.current({
        pickup: locationOnRoad(draftNow.pickup, pickupWay.snapped),
        drop: locationOnRoad(draftNow.drop, dropWay.snapped),
      })
      roadTrip = {
        ...requestTrip,
        pickup: {
          ...pickupWay.snapped,
          label: requestTrip.pickup.label,
        },
        drop: {
          ...dropWay.snapped,
          label: requestTrip.drop.label,
        },
      }
    }
    const result = await session.api.createPool(roadTrip, key, signal)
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
      stop.query ||
      resolvedLabels[kind] ||
      ""
    ).trim()
    if (named) return named
    if (stop.source === "BROWSER") return "Current location"
    if (stop.point) return "Finding place name…"
    return "Not set"
  }
  const company =
    settings.womenOnly ? "women" : settings.menOnly ? "men" : "anyone"
  const actionsDisabled =
    session.state !== "ready" || conflict || !session.profile || created
  const leaveMinutes = leaveMinutesFromSettings(
    settings.departureStart,
    zone,
  )
  const leaveError = errors.departureStart || errors.departureEnd || ""

  useEffect(() => {
    if (!active || ask !== "when" || actionsDisabled) return
    if (settings.departureStart) return
    applyLeaveInMinutes(10)
    // Default once when the leave-time step opens empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ask, actionsDisabled, settings.departureStart, zone])

  return (
    <div className="trip-review">
      {data.pickup.point && data.drop.point ? (
        <TripContextMap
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
      )}
      <div className="trip-review-panel">
        <div className="trip-review-sheet">
          {phase === "matches" && matchTrip ? (
            <LiveMatches
              trip={matchTrip}
              timeZone={zone}
              session={session}
              active={active && !created}
              autoSearch
              variant="planner"
              onOpenRides={onOpenRides}
              onCreateRide={createRideFromTrip}
              onCreated={onConfirmed}
            />
          ) : null}
          {phase === "asks" ? (
          <div className="ride-ask" aria-live="polite">
            {ask === "when" && (
              <fieldset disabled={actionsDisabled} className="ride-ask-when">
                <legend className="ride-ask-heading">
                  <span>When are you leaving?</span>
                  <span className="ride-ask-progress">
                    {askIndex + 1} of {ASKS.length}
                  </span>
                </legend>
                <select
                  id={timeField}
                  className="ride-ask-select"
                  value={leaveMinutes}
                  required
                  aria-label="Leave in how many minutes"
                  aria-invalid={!!leaveError}
                  aria-describedby={leaveError ? `${timeField}-error` : undefined}
                  onChange={(event) =>
                    applyLeaveInMinutes(Number(event.target.value))
                  }
                >
                  {LEAVE_PRESETS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} minutes
                    </option>
                  ))}
                </select>
                {leaveError ? (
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
                className="ride-ask-choices ride-ask-grid-3"
                role="radiogroup"
                aria-label="Luggage units"
              >
                {LUGGAGE_OPTIONS.map((units) => (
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
                    <strong aria-hidden="true">{units}</strong>
                    <span>
                      {units === "1"
                        ? "Cabin bag"
                        : units === "2"
                          ? "One suitcase"
                          : "Two suitcases"}
                    </span>
                  </label>
                ))}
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
                    ["anyone", "Anyone", "Open to compatible co-riders"],
                    [
                      "women",
                      "Women only",
                      session.profile.gender === "WOMAN"
                        ? "Based on profiles people declare"
                        : "Available when your profile says you are a woman",
                    ],
                    [
                      "men",
                      "Men only",
                      session.profile.gender === "MAN"
                        ? "Based on profiles people declare"
                        : "Available when your profile says you are a man",
                    ],
                  ] as const
                ).map(([value, title, hint]) => {
                  const disabled =
                    (value === "women" &&
                      session.profile!.gender !== "WOMAN" &&
                      company !== "women") ||
                    (value === "men" &&
                      session.profile!.gender !== "MAN" &&
                      company !== "men")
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
                            verifiedOnly: false,
                          })
                        }
                      />
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </label>
                  )
                })}
              </div>
              {errors.womenOnly || errors.menOnly ? (
                <Status error>{errors.womenOnly || errors.menOnly}</Status>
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
          {phase === "matches" || askIndex > 0 ? (
            <Button
              type="button"
              emphasis="outline"
              disabled={busy || created}
              onClick={handleBack}
            >
              Back
            </Button>
          ) : (
            <span className="ride-ask-footer-spacer" aria-hidden="true" />
          )}
          {phase === "matches" ? (
            <span className="ride-ask-footer-spacer" aria-hidden="true" />
          ) : ask === "people" ? (
            <Button
              type="button"
              disabled={busy || created || conflict || session.state !== "ready"}
              onClick={handleFindMatches}
            >
              Continue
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
