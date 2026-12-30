"use client";
import {
  tripTimeZone,
  type TripSettings,
  type MyProfile,
} from "@costride/shared";
import { Button, FieldErrorSummary, FormField } from "./ui";
import { presetAt, withDepartureAt } from "../lib/departure-slots";
import { DeparturePicker } from "./departure-picker";
import { TimeZonePicker } from "./time-zone-picker";
import { Disclosure } from "./workspace-ui";

export const FlightNumberField = ({ value, error, onChange, onSubmit }: {
  value: string
  error?: string | undefined
  onChange: (value: string) => void
  onSubmit?: () => void
}) => (
  <FormField
    id="trip-flightNumber"
    label="Flight number (optional)"
    hint="For reference only. Savari doesn’t track delays."
    {...(error ? { error } : {})}
  >
    <input
      id="trip-flightNumber"
      value={value}
      maxLength={16}
      autoComplete="off"
      autoCapitalize="characters"
      enterKeyHint={onSubmit ? "done" : undefined}
      aria-describedby="trip-flightNumber-help"
      aria-invalid={!!error}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (!onSubmit || event.key !== "Enter" || event.nativeEvent.isComposing) return
        event.preventDefault()
        onSubmit()
      }}
    />
  </FormField>
)

export function TripDetails({
  value,
  onChange,
  disabled,
  errors,
  profile,
  timingOnly = false,
  hideFlight = false,
}: {
  value: TripSettings;
  onChange: (next: TripSettings) => void;
  disabled: boolean;
  errors: Partial<Record<keyof TripSettings, string>>;
  profile: MyProfile;
  timingOnly?: boolean;
  hideFlight?: boolean;
}) {
  const zone = tripTimeZone(value);
  const scheduled = value.kind === "SCHEDULED";
  const presets = scheduled
    ? [[60, "In 1 hour"], [180, "In 3 hours"]] as const
    : [[2, "Leave soon"], [15, "Leave in 15 minutes"]] as const;
  return (
    <fieldset disabled={disabled} className="trip-details">
      <legend className={timingOnly ? "sr-only" : undefined}>{timingOnly ? "Scheduled pickup" : "Departure and party"}</legend>
      <FieldErrorSummary fields={[
        { id: "trip-timeZone", label: "Pickup timezone", error: errors.timeZone },
        { id: "trip-departureStart", label: "Earliest pickup", error: errors.departureStart },
        { id: "trip-departureEnd", label: "Latest pickup", error: errors.departureEnd },
        { id: "trip-flightNumber", label: "Flight number", error: errors.flightNumber },
      ]} />
      <div className="departure-quick">
        <p className="field-help">
          {scheduled
            ? "Scheduled trips start 30 minutes to 12 hours ahead."
            : "Live rides start within 45 minutes."}
        </p>
        <div className="departure-presets" role="group" aria-label="Quick choices">
          {presets.map(([minutes, label]) => (
            <Button
              key={minutes}
              type="button"
              emphasis="outline"
              onClick={() => onChange(withDepartureAt(value, presetAt(minutes)))}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <DeparturePicker value={value} onChange={onChange} disabled={disabled} errors={errors} />
      <FormField
        id="trip-timeZone"
        label="Pickup timezone"
        hint={
          value.timeZone
            ? "Check the pickup zone. Changing it keeps the times you enter."
            : "This older draft uses Asia/Kolkata. Its times have kept their original meaning."
        }
        {...(errors.timeZone ? { error: errors.timeZone } : {})}
      >
        <TimeZonePicker
          zone={zone}
          disabled={disabled}
          invalid={!!errors.timeZone}
          onChange={(timeZone) => {
            const next = { ...value, timeZone };
            delete next.departureStartOccurrence;
            delete next.departureEndOccurrence;
            onChange(next);
          }}
        />
      </FormField>
      {scheduled && !hideFlight && (
        <Disclosure
          title={value.flightNumber?.trim() ? `Flight number · ${value.flightNumber.trim()}` : "Add a flight number (optional)"}
          open={!!value.flightNumber || !!errors.flightNumber}
          className="departure-flight"
        >
          <FlightNumberField
            value={value.flightNumber ?? ""}
            error={errors.flightNumber}
            onChange={(flightNumber) => onChange({ ...value, flightNumber })}
          />
        </Disclosure>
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
