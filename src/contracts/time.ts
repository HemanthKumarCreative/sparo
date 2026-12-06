import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";

// Drafts written before timezone selection existed must keep their original meaning.
export const legacyTripTimeZone = "Asia/Kolkata";
export function isNamedTimeZone(value: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+./-]{0,99}$/.test(value)) return false;
  try {
    Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value);
    return true;
  } catch {
    return false;
  }
}
export const timeZoneSchema = z
  .string()
  .max(100)
  .refine(isNamedTimeZone, "Choose a valid IANA timezone");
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
