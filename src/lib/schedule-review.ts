import { defaultPolicy, departureInput } from "@costride/shared"
import { dayLabel } from "./departure-slots"

/** The API opens reconfirmation 30 minutes before departure. */
const RECONFIRM_LEAD_MS = 30 * 60_000

export const LUGGAGE_OPTIONS = ["No bags", "Cabin bag", "One suitcase", "Suitcase + bag", "Two suitcases"] as const

export const seatsLabel = (seats: number) => (seats === 1 ? "Just me" : "Me + 1")

export const luggageLabel = (units: string | number) =>
  units === "" ? "Not set" : (LUGGAGE_OPTIONS[Number(units)] ?? (Number(units) > 0 ? `${units} luggage units` : "Not set"))

export const companyLabel = ({ womenOnly, menOnly }: { womenOnly: boolean; menOnly?: boolean | undefined }) =>
  womenOnly ? "Women only" : menOnly ? "Men only" : "Anyone"

/** Display only. Stored and submitted zones keep their original identifier. */
const zoneAliases: Record<string, string> = { "Asia/Calcutta": "Asia/Kolkata" }

export const zoneLabel = (timeZone: string) => (zoneAliases[timeZone] ?? timeZone).replaceAll("_", " ")

const dayOf = (at: number, timeZone: string) => departureInput(at, timeZone).slice(0, 10)
const dateOf = (at: number, timeZone: string, now: number) => {
  const { name, date } = dayLabel(dayOf(at, timeZone), timeZone, now)
  return /^\d{4}$/.test(date) ? `${name.replace(",", "")} ${date}` : `${name}, ${date.replace(",", "")}`
}
const clockIn = (timeZone: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone })

export const clockLabel = (value: string, timeZone: string) => clockIn(timeZone).format(Date.parse(value))

/** One pickup moment, split the same way as a window. */
export const pickupMoment = (value: string, timeZone: string, now = Date.now()) => {
  const at = Date.parse(value)
  const { name, date } = dayLabel(dayOf(at, timeZone), timeZone, now)
  return {
    time: clockLabel(value, timeZone),
    day: /^\d{4}$/.test(date) ? dateOf(at, timeZone, now) : name,
    date: dateOf(at, timeZone, now),
  }
}

export type ScheduleWindow = {
  time: string
  date: string
  zone: string
  reconfirmFrom: string
  expiresAt: string
}

/** Separate the parts of a pickup window without hiding midnight or a clock change. */
export const scheduleWindow = (start: string, end: string, timeZone: string, now = Date.now()): ScheduleWindow => {
  const first = Date.parse(start)
  const last = Date.parse(end)
  const clock = clockIn(timeZone)
  const offsetFormat = new Intl.DateTimeFormat("en-IN", { timeZone, timeZoneName: "shortOffset" })
  const offsetAt = (at: number) =>
    offsetFormat.formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? ""
  const sameDay = (at: number) => dayOf(at, timeZone) === dayOf(first, timeZone)
  const clocksChange = offsetAt(first) !== offsetAt(last)
  const crossesMidnight = !sameDay(last)
  const timeAt = (at: number) => (clocksChange ? `${clock.format(at)} ${offsetAt(at)}` : clock.format(at))
  // Across midnight formatRange adds numeric dates, which `date` already names.
  const time = clocksChange || crossesMidnight
    ? `${timeAt(first)} – ${timeAt(last)}`
    : (clock.formatRange?.(first, last) ?? `${timeAt(first)} – ${timeAt(last)}`)
  const nearby = (at: number) => (sameDay(at) ? timeAt(at) : `${timeAt(at)}, ${dateOf(at, timeZone, now)}`)
  const zoneName = zoneLabel(timeZone)
  const firstDate = dateOf(first, timeZone, now)
  return {
    time,
    date: crossesMidnight ? `${firstDate} – ${dateOf(last, timeZone, now)}` : firstDate,
    zone: clocksChange || !offsetAt(first) ? zoneName : `${zoneName} (${offsetAt(first)})`,
    reconfirmFrom: nearby(first - RECONFIRM_LEAD_MS),
    expiresAt: nearby(last),
  }
}

/** First instant at which this departure is too soon to publish. */
export const scheduleDeadline = (start: string) =>
  Date.parse(start) - defaultPolicy.scheduledMinSeconds * 1000 + 1

export const scheduleTooSoon = (start: string, now = Date.now()) => now >= scheduleDeadline(start)
