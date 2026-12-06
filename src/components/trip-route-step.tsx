"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  emptyTripSettings,
  tripSettingsErrors,
  tripTimeZone,
  type TripSettings,
  type TripDraftData,
  type RoutePreview,
} from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import type { useRiderSession } from "../lib/use-rider-session";
import { errorText } from "../lib/api";
import { tripFromDraft } from "../lib/trip";
import { deviceTimeZone } from "../lib/time-zone";
import { TripDetails } from "./trip-details";
import { RouteReview } from "./route-review";
import { LiveMatches } from "./live-matches";
import { SchedulePublish } from "./schedule-publish";
import { Button, Status } from "./ui";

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
  data: TripDraftData;
  update: (settings: TripSettings) => void;
  session: ReturnType<typeof useRiderSession>;
  config: MapConfig | null;
  active: boolean;
  edit: (kind: "pickup" | "drop") => void;
  conflict: boolean;
  onOpenRides: () => void;
}) {
  const [initialZone] = useState(deviceTimeZone);
  const settings = data.settings ?? emptyTripSettings(initialZone),
    scheduled = settings.kind === "SCHEDULED",
    departureReady = Boolean(
      settings.departureStart && settings.departureEnd,
    ),
    fingerprint = JSON.stringify(data),
    latest = useRef(fingerprint),
    request = useRef<AbortController | null>(null),
    mounted = useRef(true),
    summary = useRef<HTMLDivElement>(null),
    [errors, setErrors] = useState<Partial<Record<keyof TripSettings, string>>>(
      {},
    ),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<RoutePreview | null>(null);
  latest.current = fingerprint;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setPreview(null);
    setMessage("");
  }, [fingerprint, session.state]);
  useEffect(() => {
    if (!active) {
      request.current?.abort();
      request.current = null;
      setBusy(false);
    }
  }, [active]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      request.current ||
      session.state !== "ready" ||
      !session.profile ||
      conflict
    )
      return;
    const nextErrors = tripSettingsErrors(settings);
    if (settings.womenOnly && session.profile.gender !== "WOMAN")
      nextErrors.womenOnly =
        "Update your profile or turn off women-only journeys.";
    if (settings.verifiedOnly && !session.profile.contact_shared)
      nextErrors.verifiedOnly =
        "Verify your phone in Your profile, or turn off this preference.";
    setErrors(nextErrors);
    setPreview(null);
    const first = Object.keys(nextErrors)[0];
    if (first) {
      setMessage("Check the highlighted ride details.");
      requestAnimationFrame(() =>
        document.getElementById(`trip-${first}`)?.focus(),
      );
      return;
    }
    if (!data.pickup.confirmedAt || !data.drop.confirmedAt) {
      setMessage("Confirm both pins before checking your route.");
      return;
    }
    const controller = new AbortController(),
      submitted = fingerprint;
    request.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = scheduled
        ? await session.api.previewSchedule(
            {
              trip: tripFromDraft(data),
              flightNumber: settings.flightNumber?.trim() || null,
            },
            controller.signal,
          )
        : await session.api.previewRoute(
            tripFromDraft(data),
            controller.signal,
          );
      if (
        !mounted.current ||
        controller.signal.aborted ||
        latest.current !== submitted
      )
        return;
      setPreview(result);
      requestAnimationFrame(() => summary.current?.focus());
    } catch (error) {
      if (
        !mounted.current ||
        controller.signal.aborted ||
        latest.current !== submitted
      )
        return;
      session.fail(error);
      setMessage(errorText(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }
  return (
    <div className="trip-route-step">
      <div className="route-workspace">
        <form
          className="journey-settings"
          noValidate
          onSubmit={(event) => void submit(event)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.nativeEvent.isComposing)
              event.preventDefault();
          }}
        >
          <fieldset disabled={session.state !== "ready" || conflict}>
            <legend>Ride timing</legend>
            <div className="radio-grid">
              {(["LIVE", "SCHEDULED"] as const).map((kind) => (
                <label className="radio-option" key={kind}>
                  <input
                    type="radio"
                    name="ride-timing"
                    checked={(settings.kind ?? "LIVE") === kind}
                    onChange={() =>
                      update({
                        ...settings,
                        kind,
                        departureStart: "",
                        departureEnd: "",
                      })
                    }
                  />
                  {kind === "LIVE"
                    ? "Live · within 30 minutes"
                    : "Scheduled · plan ahead"}
                </label>
              ))}
            </div>
          </fieldset>
          <TripDetails
            value={settings}
            errors={errors}
            disabled={session.state !== "ready" || conflict}
            profile={session.profile!}
            onChange={(value) => {
              setErrors({});
              update(value);
            }}
          />
          {conflict && (
            <Status error>
              Review the saved draft conflict before checking a route.
            </Status>
          )}
          <Button
            type="submit"
            busy={busy}
            disabled={
              session.state !== "ready" ||
              conflict ||
              !data.pickup.confirmedAt ||
              !data.drop.confirmedAt
            }
          >
            Check road route
          </Button>
          <div className="feedback-space">
            <Status error={!!message}>
              {message ||
                (busy
                  ? "Checking your selected pins against the road network…"
                  : !data.pickup.confirmedAt || !data.drop.confirmedAt
                    ? !data.pickup.confirmedAt && !data.drop.confirmedAt
                      ? "Confirm both pickup and destination pins first. Selecting a place is not enough — use Confirm pin on each step."
                      : !data.pickup.confirmedAt
                        ? "Confirm your pickup pin first (step 1 · Pickup)."
                        : "Confirm your destination pin first (step 2 · Destination)."
                    : "Checking a route does not create a pool or book a cab.")}
            </Status>
          </div>
        </form>
        <div className="journey-results">
          {preview && (
            <div ref={summary} tabIndex={-1}>
              {active && (
                <RouteReview
                  preview={preview}
                  config={config}
                  edit={edit}
                  timeZone={tripTimeZone(settings)}
                />
              )}
            </div>
          )}
          {preview && !scheduled && departureReady && (
            <LiveMatches
              key={fingerprint}
              trip={tripFromDraft(data)}
              timeZone={tripTimeZone(settings)}
              session={session}
              active={active && !conflict}
              onOpenRides={onOpenRides}
              onSchedule={() => {
                setPreview(null);
                update({
                  ...settings,
                  kind: "SCHEDULED",
                  departureStart: "",
                  departureEnd: "",
                });
              }}
            />
          )}
          {preview && scheduled && departureReady && (
            <SchedulePublish
              key={fingerprint}
              details={{
                trip: tripFromDraft(data),
                flightNumber: settings.flightNumber?.trim() || null,
              }}
              timeZone={tripTimeZone(settings)}
              session={session}
              active={active && !conflict}
              onOpenRides={onOpenRides}
            />
          )}
          {!preview && (
            <div className="route-placeholder">
              <span className="route-mark" aria-hidden="true">
                <i />
                <i />
              </span>
              <h3>Your journey takes shape here</h3>
              <p>
                Choose when you're leaving and who's coming. Then check the road
                route to find compatible rides.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
