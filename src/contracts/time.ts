import { Temporal } from "@js-temporal/polyfill";
import { defaultPolicy } from "./config";
import { tripTimeZone, type TripSettings } from "./journeys";
import { timeZoneSchema, legacyTripTimeZone, isNamedTimeZone } from "./time-zones";

export type DepartureOccurrence = "earlier" | "later";
export type DepartureChoice = {
  instant: string;
  offset: string;
  occurrence: DepartureOccurrence;
};
export type DepartureResolution =
  | {
      kind: "VALID";
      choices: [DepartureChoice] | [DepartureChoice, DepartureChoice];
    }
  | { kind: "INVALID_INPUT" | "INVALID_ZONE" | "NONEXISTENT"; choices: [] };

export function departureInput(
  instant: number,
  timeZone = legacyTripTimeZone,
): string {
  return Temporal.Instant.fromEpochMilliseconds(instant)
    .toZonedDateTimeISO(timeZone)
    .toPlainDateTime()
    .toString({ smallestUnit: "minute" });
}
export function resolveDeparture(
  value: string,
  timeZone = legacyTripTimeZone,
): DepartureResolution {
  if (!isNamedTimeZone(timeZone)) return { kind: "INVALID_ZONE", choices: [] };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    return { kind: "INVALID_INPUT", choices: [] };
  try {
    const plain = Temporal.PlainDateTime.from(value, { overflow: "reject" });
    const earlier = plain.toZonedDateTime(timeZone, {
      disambiguation: "earlier",
    });
    const later = plain.toZonedDateTime(timeZone, { disambiguation: "later" });
    // Both resolutions shift a skipped wall time. Never silently normalize it.
    if (
      !earlier.toPlainDateTime().equals(plain) ||
      !later.toPlainDateTime().equals(plain)
    )
      return { kind: "NONEXISTENT", choices: [] };
    const choice = (
      zoned: Temporal.ZonedDateTime,
      occurrence: DepartureOccurrence,
    ): DepartureChoice => ({
      instant: new Date(zoned.epochMilliseconds).toISOString(),
      offset: zoned.offset,
      occurrence,
    });
    return {
      kind: "VALID",
      choices:
        earlier.epochNanoseconds === later.epochNanoseconds
          ? [choice(earlier, "earlier")]
          : [choice(earlier, "earlier"), choice(later, "later")],
    };
  } catch {
    return { kind: "INVALID_INPUT", choices: [] };
  }
}
export function departureInstant(
  value: string,
  timeZone = legacyTripTimeZone,
  occurrence?: DepartureOccurrence,
): string | null {
  const result = resolveDeparture(value, timeZone);
  if (result.kind !== "VALID") return null;
  if (result.choices.length === 1) return result.choices[0].instant;
  return (
    result.choices.find((choice) => choice.occurrence === occurrence)
      ?.instant ?? null
  );
}
export function departureOccurrence(
  instant: number,
  timeZone: string,
): DepartureOccurrence | undefined {
  const result = resolveDeparture(departureInput(instant, timeZone), timeZone);
  if (result.kind !== "VALID" || result.choices.length !== 2) return undefined;
  const offset =
    Temporal.Instant.fromEpochMilliseconds(instant).toZonedDateTimeISO(
      timeZone,
    ).offset;
  return result.choices.find((choice) => choice.offset === offset)?.occurrence;
}

export function tripSettingsErrors(settings: TripSettings, now = Date.now()) {
  const errors: Partial<Record<keyof TripSettings, string>> = {};
  const zone = tripTimeZone(settings);
  if (!timeZoneSchema.safeParse(zone).success)
    errors.timeZone = "Choose a valid pickup timezone.";
  const start = departureInstant(
      settings.departureStart,
      zone,
      settings.departureStartOccurrence,
    ),
    end = departureInstant(
      settings.departureEnd,
      zone,
      settings.departureEndOccurrence,
    );
  const dateError = (value: string, title: string) => {
    const result = resolveDeparture(value, zone);
    if (result.kind === "NONEXISTENT")
      return `This time does not occur in ${zone} because clocks change. Choose another time.`;
    if (result.kind === "VALID" && result.choices.length === 2)
      return "This time occurs twice. Choose the first or second occurrence.";
    return `Choose ${title} pickup date and time in ${zone}.`;
  };
  if (!start)
    errors.departureStart = dateError(settings.departureStart, "an earliest");
  else if (
    settings.kind === "SCHEDULED" &&
    (Date.parse(start) < now + defaultPolicy.scheduledMinSeconds * 1000 ||
      Date.parse(start) > now + defaultPolicy.scheduledMaxSeconds * 1000)
  )
    errors.departureStart =
      "Choose a scheduled pickup between 30 minutes and 12 hours from now.";
  else if (
    settings.kind !== "SCHEDULED" &&
    (Date.parse(start) < now - 60000 || Date.parse(start) > now + defaultPolicy.liveLeadSeconds * 1000)
  )
    errors.departureStart =
      `Choose a pickup within the next ${defaultPolicy.liveLeadSeconds / 60} minutes, or refresh the departure window.`;
  if (!end) errors.departureEnd = dateError(settings.departureEnd, "a latest");
  else if (Date.parse(end) <= now)
    errors.departureEnd = "This pickup window has passed. Choose a new time.";
  else if (
    start &&
    (Date.parse(end) < Date.parse(start) ||
      Date.parse(end) - Date.parse(start) > 1800000)
  )
    errors.departureEnd =
      "Latest pickup must follow earliest pickup, within a 30-minute window.";
  if (
    settings.luggageUnits === "" ||
    Number(settings.luggageUnits) > defaultPolicy.maxLuggageUnits
  )
    errors.luggageUnits = `Enter 0 to ${defaultPolicy.maxLuggageUnits} luggage units.`;
  if (
    settings.kind === "SCHEDULED" &&
    !/^[A-Za-z0-9 -]{0,16}$/.test(settings.flightNumber ?? "")
  )
    errors.flightNumber = "Use up to 16 letters, digits, spaces or hyphens.";
  return errors;
}
