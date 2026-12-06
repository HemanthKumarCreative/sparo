import { isNamedTimeZone, legacyTripTimeZone } from "@costride/shared";
import fallbackZones from "./time-zones.json";

export function deviceTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isNamedTimeZone(zone)) return zone;
  } catch {
    /* Explicit UTC fallback, never an inferred pickup timezone. */
  }
  return "UTC";
}
export function availableTimeZones(selected: string): string[] {
  // The bundled IANA list is exported from Node's ICU for older WebViews that
  // know named zones but do not expose Intl.supportedValuesOf yet.
  const known =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : fallbackZones.filter(isNamedTimeZone);
  return [
    ...new Set([
      "UTC",
      legacyTripTimeZone,
      selected,
      deviceTimeZone(),
      ...known,
    ]),
  ].sort();
}
export function localTimestamp(value: string, timeZone: string): string {
  return `${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(value))} · ${timeZone}`;
}
