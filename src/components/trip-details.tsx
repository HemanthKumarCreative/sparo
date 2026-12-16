"use client";
import { useMemo } from "react";
import {
  departureInput,
  departureOccurrence,
  resolveDeparture,
  tripTimeZone,
  type TripSettings,
  type MyProfile,
} from "@costride/shared";
import { Button, FormField } from "./ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { availableTimeZones } from "../lib/time-zone";

export function TripDetails({
  value,
  onChange,
  disabled,
  errors,
  profile,
  timingOnly = false,
}: {
  value: TripSettings;
  onChange: (next: TripSettings) => void;
  disabled: boolean;
  errors: Partial<Record<keyof TripSettings, string>>;
  profile: MyProfile;
  timingOnly?: boolean;
}) {
  const zone = tripTimeZone(value),
    zones = useMemo(() => availableTimeZones(zone), [zone]);
  function preset(minutes: number) {
    const start = Date.now() + minutes * 60000;
    const next = {
      ...value,
      departureStart: departureInput(start, zone),
      departureEnd: departureInput(start + 15 * 60000, zone),
    };
    delete next.departureStartOccurrence;
    delete next.departureEndOccurrence;
    const first = departureOccurrence(start, zone),
      last = departureOccurrence(start + 15 * 60000, zone);
    if (first) next.departureStartOccurrence = first;
    if (last) next.departureEndOccurrence = last;
    onChange(next);
  }
  return (
    <fieldset disabled={disabled} className="trip-details">
      <legend>{timingOnly ? "Scheduled pickup" : "Departure and party"}</legend>
      <p className="field-help">
        {value.kind === "SCHEDULED"
          ? "Scheduled trips start 30 minutes to 12 hours ahead."
          : "Live rides start within 30 minutes."}{" "}
        Choose the timezone at your pickup, then enter local pickup times.
      </p>
      <FormField
        id="trip-timeZone"
        label="Pickup timezone"
        hint={
          value.timeZone
            ? "The initial choice comes from your device, not the pin. Check it if your pickup is elsewhere."
            : "This older draft uses Asia/Kolkata. Its times have kept their original meaning."
        }
        {...(errors.timeZone ? { error: errors.timeZone } : {})}
      >
        <Select
          value={zone}
          disabled={disabled}
          onValueChange={(timeZone) => {
            const next = { ...value, timeZone };
            delete next.departureStartOccurrence;
            delete next.departureEndOccurrence;
            onChange(next);
          }}
        >
          <SelectTrigger
            id="trip-timeZone"
            aria-describedby="trip-timeZone-help"
            aria-invalid={!!errors.timeZone}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {zones.map((timeZone) => (
              <SelectItem key={timeZone} value={timeZone}>
                {timeZone.replaceAll("_", " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <p className="field-help">
        All pickup times below use {zone}. Changing timezone keeps the clock
        times you entered; review them before checking the route.
      </p>
      <div className="actions departure-presets">
        <Button
          type="button"
          emphasis="outline"
          onClick={() => preset(value.kind === "SCHEDULED" ? 60 : 2)}
        >
          {value.kind === "SCHEDULED" ? "In 1 hour" : "Leave soon"}
        </Button>
        <Button
          type="button"
          emphasis="outline"
          onClick={() => preset(value.kind === "SCHEDULED" ? 180 : 15)}
        >
          {value.kind === "SCHEDULED" ? "In 3 hours" : "Leave in 15 minutes"}
        </Button>
      </div>
      <div className="departure-fields">
        {(["departureStart", "departureEnd"] as const).map((key) => {
          const title = key === "departureStart" ? "Earliest" : "Latest";
          const occurrenceKey =
            key === "departureStart"
              ? "departureStartOccurrence"
              : "departureEndOccurrence";
          const resolution = resolveDeparture(value[key], zone);
          return (
            <div key={key}>
              <FormField
                id={`trip-${key}`}
                label={`${title} pickup`}
                hint={
                  key === "departureStart"
                    ? `Local time in ${zone}. Choose when you can be ready at your pin.`
                    : `Local time in ${zone}. Allow up to 30 minutes after earliest pickup.`
                }
                {...(errors[key] ? { error: errors[key] } : {})}
              >
                <input
                  id={`trip-${key}`}
                  type="datetime-local"
                  value={value[key]}
                  required
                  aria-describedby={`trip-${key}-help`}
                  aria-invalid={!!errors[key]}
                  onChange={(event) => {
                    const next = { ...value, [key]: event.target.value };
                    delete next[occurrenceKey];
                    onChange(next);
                  }}
                />
              </FormField>
              {resolution.kind === "VALID" &&
                resolution.choices.length === 2 && (
                  <fieldset aria-describedby={`trip-${key}-help`}>
                    <legend>Which {title.toLowerCase()} pickup time?</legend>
                    <p className="field-help">
                      Clocks repeat this local time. Choose the intended
                      occurrence.
                    </p>
                    {resolution.choices.map((choice, i) => (
                      <label className="radio-option" key={choice.occurrence}>
                        <input
                          type="radio"
                          name={occurrenceKey}
                          checked={value[occurrenceKey] === choice.occurrence}
                          onChange={() =>
                            onChange({
                              ...value,
                              [occurrenceKey]: choice.occurrence,
                            })
                          }
                        />
                        {i === 0 ? "First" : "Second"} occurrence · UTC
                        {choice.offset}
                      </label>
                    ))}
                  </fieldset>
                )}
            </div>
          );
        })}
      </div>
      {value.kind === "SCHEDULED" && (
        <FormField
          id="trip-flightNumber"
          label="Flight number (optional)"
          hint="A note for your trip only. Flight times and delays are not tracked automatically."
          {...(errors.flightNumber ? { error: errors.flightNumber } : {})}
        >
          <input
            id="trip-flightNumber"
            value={value.flightNumber ?? ""}
            maxLength={16}
            aria-describedby="trip-flightNumber-help"
            aria-invalid={!!errors.flightNumber}
            onChange={(event) =>
              onChange({ ...value, flightNumber: event.target.value })
            }
          />
        </FormField>
      )}
      {!timingOnly && <>
      <fieldset aria-describedby="party-help">
        <legend>Passenger seats</legend>
        <div className="radio-grid">
          {([1, 2] as const).map((seats) => (
            <label className="radio-option" key={seats}>
              <input
                type="radio"
                name="party-seats"
                checked={value.seatsNeeded === seats}
                onChange={() => onChange({ ...value, seatsNeeded: seats })}
              />
              {seats === 1 ? "Just me · 1 seat" : "Me + 1 companion · 2 seats"}
            </label>
          ))}
        </div>
        <p className="field-help" id="party-help">
          Include everyone travelling with you. The pilot allows up to three
          passenger seats across all rider accounts.
        </p>
      </fieldset>
      <FormField
        id="trip-luggageUnits"
        label="Luggage units"
        hint="Cabin bag = 1; large suitcase = 2. Up to 4 units per cab; actual boot space must be checked with the driver."
        {...(errors.luggageUnits ? { error: errors.luggageUnits } : {})}
      >
        <input
          id="trip-luggageUnits"
          type="number"
          inputMode="numeric"
          min={0}
          max={4}
          step={1}
          value={value.luggageUnits}
          aria-describedby="trip-luggageUnits-help"
          aria-invalid={!!errors.luggageUnits}
          required
          onChange={(event) => {
            if (/^\d{0,2}$/.test(event.target.value))
              onChange({ ...value, luggageUnits: event.target.value });
          }}
        />
      </FormField>
      <fieldset className="ride-preferences">
        <legend>Co-rider preferences</legend>
        <label className="radio-option">
          <input
            id="trip-womenOnly"
            type="checkbox"
            checked={value.womenOnly}
            disabled={profile.gender !== "WOMAN" && !value.womenOnly}
            aria-describedby="women-preference-help"
            aria-invalid={!!errors.womenOnly}
            onChange={(event) =>
              onChange({ ...value, womenOnly: event.target.checked })
            }
          />
          Women-only journey
        </label>
        <p
          id="women-preference-help"
          className="field-help"
          data-error={!!errors.womenOnly}
        >
          {errors.womenOnly ||
            (profile.gender === "WOMAN"
              ? "Based on self-declared profiles, not identity checks. Choose this only when you and any companion are women."
              : "Available when your profile identifies you as a woman. You can update this in Your profile.")}
        </p>
        <label className="radio-option">
          <input
            id="trip-verifiedOnly"
            type="checkbox"
            checked={value.verifiedOnly}
            disabled={!profile.contact_shared && !value.verifiedOnly}
            aria-describedby="contact-preference-help"
            aria-invalid={!!errors.verifiedOnly}
            onChange={(event) =>
              onChange({ ...value, verifiedOnly: event.target.checked })
            }
          />
          Only phone-verified riders
        </label>
        <p
          id="contact-preference-help"
          className="field-help"
          data-error={!!errors.verifiedOnly}
        >
          {errors.verifiedOnly ||
            (profile.contact_shared
              ? "Phone verification is not an identity or background check."
              : "Sign in with your phone to use this preference. Verification is optional and is not identity verification.")}
        </p>
      </fieldset>
      </>}
    </fieldset>
  );
}
