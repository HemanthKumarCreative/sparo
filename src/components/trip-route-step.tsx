"use client"
import { useEffect, useId, useRef, useState } from "react"
import {
  departureInput,
  departureInstant,
  departureOccurrence,
  emptyTripSettings,
  tripSettingsErrors,
  tripTimeZone,
  type TripSettings,
  type TripDraftData,
} from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import type { useRiderSession } from "../lib/use-rider-session"
import { ApiError, errorText } from "../lib/api"
import { tripFromDraft } from "../lib/trip"
import { deviceTimeZone } from "../lib/time-zone"
import { TripContextMap } from "./trip-context-map"
import { Button, FormField, Status } from "./ui"
import { cn } from "@/lib/utils"

type Ask = "when" | "seats" | "bags" | "people"

const ASKS: Ask[] = ["when", "seats", "bags", "people"]
const SEAT_OPTIONS = [1, 2, 3] as const
const LUGGAGE_OPTIONS = ["1", "2", "3"] as const

export function TripRouteStep({
  data,
  update,
  session,
  config,
  active,
  edit,
  conflict,
  onOpenRides,
}: {
  data: TripDraftData
  update: (settings: TripSettings) => void
  session: ReturnType<typeof useRiderSession>
  config: MapConfig | null
  active: boolean
  edit: (kind: "pickup" | "drop") => void
  conflict: boolean
  onOpenRides: () => void
}) {
  const [initialZone] = useState(deviceTimeZone)
  const settings = data.settings ?? emptyTripSettings(initialZone)
  const zone = tripTimeZone(settings)
  const fingerprint = JSON.stringify(data)
  const latest = useRef(fingerprint)
  const request = useRef<AbortController | null>(null)
  const mutationKey = useRef<string | null>(null)
  const mounted = useRef(true)
  const timeField = useId()
  const [errors, setErrors] = useState<
    Partial<Record<keyof TripSettings, string>>
  >({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(false)
  const [ask, setAsk] = useState<Ask>("when")
  const askIndex = ASKS.indexOf(ask)
  latest.current = fingerprint

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      request.current?.abort()
    }
  }, [])

  useEffect(() => {
    request.current?.abort()
    request.current = null
    setBusy(false)
    setMessage("")
    setCreated(false)
  }, [fingerprint, session.state])

  useEffect(() => {
    if (!active) {
      request.current?.abort()
      request.current = null
      setBusy(false)
    }
  }, [active])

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
    setAsk(ASKS[Math.max(askIndex - 1, 0)]!)
  }

  const handleConfirmRide = async () => {
    if (
      request.current ||
      session.state !== "ready" ||
      !session.profile ||
      conflict ||
      created
    )
      return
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
      return
    }
    if (!data.pickup.confirmedAt || !data.drop.confirmedAt) {
      setMessage("Set both pickup and destination before confirming.")
      return
    }
    let trip
    try {
      trip = tripFromDraft(data)
    } catch {
      setMessage("Confirm both pins and a leave time first.")
      return
    }
    if (!mutationKey.current) mutationKey.current = crypto.randomUUID()
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setMessage("")
    try {
      const result = await session.api.createPool(
        trip,
        mutationKey.current,
        controller.signal,
      )
      if (controller.signal.aborted || !mounted.current) return
      mutationKey.current = null
      session.publish({
        ...session.profile,
        pool_id: result.poolId,
      })
      setCreated(true)
      setMessage("Your ride was created.")
      window.setTimeout(() => {
        if (mounted.current) onOpenRides()
      }, 700)
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return
      session.fail(error)
      const unknown =
        !(error instanceof ApiError) ||
        error.status === 0 ||
        error.status >= 500
      if (!unknown) mutationKey.current = null
      setMessage(errorText(error))
    } finally {
      if (request.current === controller) {
        request.current = null
        if (mounted.current) setBusy(false)
      }
    }
  }

  const stopLabel = (kind: "pickup" | "drop") =>
    data[kind].landmark ||
    data[kind].query ||
    (data[kind].source === "BROWSER"
      ? "Current location"
      : data[kind].point
        ? "Selected location"
        : "Not set")
  const company =
    settings.womenOnly ? "women" : settings.menOnly ? "men" : "anyone"
  const actionsDisabled =
    session.state !== "ready" || conflict || !session.profile || created

  return (
    <div className="trip-review">
      {data.pickup.point && data.drop.point ? (
        <TripContextMap
          config={config}
          pickup={{ point: data.pickup.point, label: stopLabel("pickup") }}
          drop={{ point: data.drop.point, label: stopLabel("drop") }}
          onEdit={edit}
        />
      ) : (
        <p className="map-fallback">
          Set a destination and a pickup before confirming the ride.
        </p>
      )}
      <div className="trip-review-sheet">
        <div className="ride-ask" aria-live="polite">
          <p className="ride-ask-progress">
            {askIndex + 1} of {ASKS.length}
          </p>
          {ask === "when" && (
            <fieldset disabled={actionsDisabled}>
              <legend>When are you leaving?</legend>
              <FormField
                id={timeField}
                label="Leave time"
                hint={`Exact local time in ${zone}. Pickup window is 15 minutes from this time.`}
                {...(errors.departureStart
                  ? { error: errors.departureStart }
                  : errors.departureEnd
                    ? { error: errors.departureEnd }
                    : {})}
              >
                <input
                  id={timeField}
                  type="datetime-local"
                  className="ride-ask-time"
                  value={settings.departureStart}
                  required
                  aria-invalid={
                    !!(errors.departureStart || errors.departureEnd)
                  }
                  onChange={(event) => setExactTime(event.target.value)}
                />
              </FormField>
            </fieldset>
          )}
          {ask === "seats" && (
            <fieldset disabled={actionsDisabled}>
              <legend>How many seats?</legend>
              <div
                className="ride-ask-choices ride-ask-grid-3"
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
                    <span>
                      {seats === 1
                        ? "Just me"
                        : seats === 2
                          ? "Me + 1"
                          : "Me + 2"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {ask === "bags" && (
            <fieldset disabled={actionsDisabled}>
              <legend>Any luggage?</legend>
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
              <p className="field-help">
                Cabin bag = 1. Large suitcase = 2. Choose 1, 2, or 3 units.
              </p>
            </fieldset>
          )}
          {ask === "people" && session.profile && (
            <fieldset disabled={actionsDisabled}>
              <legend>Who can ride with you?</legend>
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
                      <span>
                        <strong>{title}</strong>
                        <span>{hint}</span>
                      </span>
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
      </div>
      <div className="ride-ask-footer" role="group" aria-label="Ride setup">
        {askIndex > 0 ? (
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
        {ask === "people" ? (
          <Button
            type="button"
            busy={busy}
            disabled={busy || created || conflict || session.state !== "ready"}
            onClick={() => void handleConfirmRide()}
          >
            Confirm ride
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
  )
}
