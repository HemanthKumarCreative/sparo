import { Temporal } from "@js-temporal/polyfill"
import {
  defaultPolicy,
  departureInput,
  departureInstant,
  departureOccurrence,
  resolveDeparture,
  tripTimeZone,
  type DepartureOccurrence,
  type TripSettings,
} from "@costride/shared"

const MINUTE = 60_000
export const SLOT_MINUTES = 5
export const DEFAULT_WINDOW_MINUTES = 15
export const MAX_WINDOW_MINUTES = 30
export const WINDOW_OPTIONS = [10, 15, 20, 30]

export type DepartureChoice = { at: number; occurrence?: DepartureOccurrence }
/** One wall-clock time. `choices` holds each instant that is still bookable. */
export type DepartureSlot = {
  value: string
  day: string
  hour: string
  minute: string
  choices: DepartureChoice[]
}
export type DepartureDay = { day: string; slots: DepartureSlot[] }

export const splitDeparture = (value: string) =>
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && !Number.isNaN(Date.parse(`${value}Z`))
    ? { day: value.slice(0, 10), hour: value.slice(11, 13), minute: value.slice(14, 16) }
    : null

/** Round a quick choice up to the next offered slot. */
export const presetAt = (minutes: number, now = Date.now()) => {
  const step = SLOT_MINUTES * MINUTE
  return Math.ceil((now + minutes * MINUTE) / step) * step
}

const instantOf = (value: string, zone: string, occurrence?: DepartureOccurrence) => {
  const instant = value ? departureInstant(value, zone, occurrence) : null
  return instant ? Date.parse(instant) : null
}

export const departureStartAt = (settings: TripSettings) =>
  instantOf(settings.departureStart, tripTimeZone(settings), settings.departureStartOccurrence)

export const departureEndAt = (settings: TripSettings) =>
  instantOf(settings.departureEnd, tripTimeZone(settings), settings.departureEndOccurrence)

export const departureRange = (kind: TripSettings["kind"], now: number) =>
  kind === "SCHEDULED"
    ? { first: now + defaultPolicy.scheduledMinSeconds * 1000, last: now + defaultPolicy.scheduledMaxSeconds * 1000 }
    : { first: now - MINUTE, last: now + defaultPolicy.liveLeadSeconds * 1000 }

const choiceAt = (at: number, zone: string): DepartureChoice => {
  const occurrence = departureOccurrence(at, zone)
  return occurrence ? { at, occurrence } : { at }
}

/** Bookable wall-clock times, grouped by the calendar day in the pickup zone. */
export const departureDays = (
  zone: string,
  range: { first: number; last: number },
  keep: number | null = null,
): DepartureDay[] => {
  const step = SLOT_MINUTES * MINUTE
  const instants: number[] = []
  for (let at = Math.ceil(range.first / step) * step; at <= range.last; at += step) instants.push(at)
  if (keep !== null && keep >= range.first && keep <= range.last && keep % step !== 0) {
    instants.push(keep)
    instants.sort((a, b) => a - b)
  }
  const slots = new Map<string, DepartureSlot>()
  for (const at of instants) {
    const value = departureInput(at, zone)
    const slot = slots.get(value) ?? { value, ...splitDeparture(value)!, choices: [] }
    slot.choices.push(choiceAt(at, zone))
    slots.set(value, slot)
  }
  const days = new Map<string, DepartureSlot[]>()
  for (const slot of slots.values()) days.set(slot.day, [...(days.get(slot.day) ?? []), slot])
  return [...days].map(([day, items]) => ({ day, slots: items }))
}

/** Keep the chosen clock time on another day or hour when it is bookable. */
export const closestSlot = (slots: DepartureSlot[], preferred: string | undefined) =>
  slots.find((slot) => slot.value.endsWith(preferred ?? "-")) ?? slots[0]

const wallMinutes = (start: string, end: string) =>
  (Date.parse(`${end}Z`) - Date.parse(`${start}Z`)) / MINUTE

/** Length of the saved pickup window in minutes, when it can be read. */
export const windowMinutes = (settings: TripSettings) => {
  const start = departureStartAt(settings)
  const end = departureEndAt(settings)
  if (start !== null && end !== null) return Math.round((end - start) / MINUTE)
  if (!splitDeparture(settings.departureStart) || !splitDeparture(settings.departureEnd)) return null
  const length = wallMinutes(settings.departureStart, settings.departureEnd)
  return Number.isFinite(length) ? length : null
}

export const keptWindowMinutes = (settings: TripSettings) => {
  const length = windowMinutes(settings)
  return length !== null && length > 0 && length <= MAX_WINDOW_MINUTES ? length : DEFAULT_WINDOW_MINUTES
}

export const withWindow = (settings: TripSettings, minutes: number): TripSettings => {
  const zone = tripTimeZone(settings)
  const next = { ...settings }
  delete next.departureEndOccurrence
  const start = departureStartAt(settings)
  if (start !== null) {
    const end = start + minutes * MINUTE
    next.departureEnd = departureInput(end, zone)
    const occurrence = departureOccurrence(end, zone)
    if (occurrence) next.departureEndOccurrence = occurrence
    return next
  }
  if (!repeatedChoices(settings.departureStart, zone).length) return settings
  next.departureEnd = Temporal.PlainDateTime.from(settings.departureStart)
    .add({ minutes })
    .toString({ smallestUnit: "minute" })
  return next
}

export const withDeparture = (
  settings: TripSettings,
  value: string,
  occurrence?: DepartureOccurrence,
  minutes = keptWindowMinutes(settings),
): TripSettings => {
  const next: TripSettings = { ...settings, departureStart: value }
  delete next.departureStartOccurrence
  if (occurrence) next.departureStartOccurrence = occurrence
  return withWindow(next, minutes)
}

export const withDepartureAt = (settings: TripSettings, at: number, minutes = DEFAULT_WINDOW_MINUTES) => {
  const zone = tripTimeZone(settings)
  return withDeparture(settings, departureInput(at, zone), departureOccurrence(at, zone), minutes)
}

/** A repeated clock time stays undecided while both occurrences are bookable. */
export const withSlot = (settings: TripSettings, slot: DepartureSlot) =>
  withDeparture(settings, slot.value, slot.choices.length === 1 ? slot.choices[0]!.occurrence : undefined)

export const repeatedChoices = (value: string, zone: string) => {
  const result = resolveDeparture(value, zone)
  return result.kind === "VALID" && result.choices.length === 2 ? result.choices : []
}

const wallDate = (day: string) => new Date(`${day}T00:00:00Z`)

export const dayLabel = (day: string, zone: string, now: number) => {
  const today = departureInput(now, zone).slice(0, 10)
  const offset = Math.round((wallDate(day).getTime() - wallDate(today).getTime()) / 86_400_000)
  const date = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
    .format(wallDate(day))
  const name = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : offset === -1 ? "Yesterday" : date
  return { name, date: name === date ? String(wallDate(day).getUTCFullYear()) : date }
}

const clock = (hour: string, minute: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...options }).format(new Date(`2000-01-01T${hour}:${minute}:00Z`))

export const hourLabel = (hour: string) => clock(hour, "00", { hour: "numeric" })
export const clockLabel = (hour: string, minute: string) => clock(hour, minute, { hour: "numeric", minute: "2-digit" })
