import { isNamedTimeZone, legacyTripTimeZone } from "../contracts/time-zones";
import fallbackZones from "./time-zones.json" with { type: "json" };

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

/** Keep the date and pickup zone clear even across midnight or a clock change. */
export function pickupWindow(start: string, end: string, timeZone: string): string {
  const first = new Date(start)
  const last = new Date(end)
  const format = new Intl.DateTimeFormat("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone,
  })
  const offset = new Intl.DateTimeFormat("en-IN", { timeZone, timeZoneName: "shortOffset" })
  const offsetAt = (at: Date) => offset.formatToParts(at).find(part => part.type === "timeZoneName")?.value
  if (offsetAt(first) !== offsetAt(last)) {
    return `${format.format(first)} ${offsetAt(first)} – ${format.format(last)} ${offsetAt(last)} · ${timeZone}`
  }
  const range = format.formatRange?.(first, last) ?? `${format.format(first)} – ${format.format(last)}`
  return `${range} · ${timeZone}`
}

/** Compact ride-card time without repeating the zone name. */
export function localTimeCompact(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(value))
}
