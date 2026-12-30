"use client"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { tripTimeZone, type DepartureOccurrence, type TripSettings } from "@costride/shared"
import {
  clockLabel,
  closestSlot,
  dayLabel,
  departureDays,
  departureEndAt,
  departureRange,
  departureStartAt,
  hourLabel,
  MAX_WINDOW_MINUTES,
  repeatedChoices,
  splitDeparture,
  WINDOW_OPTIONS,
  windowMinutes,
  withDeparture,
  withSlot,
  withWindow,
  type DepartureSlot,
} from "../lib/departure-slots"
import { pickupWindow } from "../lib/time-zone"
import { Icon } from "./icon"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select"

type PickerProps = {
  value: TripSettings
  onChange: (next: TripSettings) => void
  disabled: boolean
  errors: Partial<Record<keyof TripSettings, string>>
}

const useMinuteClock = () => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const Help = ({ id, error, children }: { id: string; error?: string | undefined; children?: ReactNode }) => {
  const text = error || children
  if (!text) return null
  return (
    <p id={`${id}-help`} className="field-help" data-error={!!error} role={error ? "alert" : undefined}>
      {text}
    </p>
  )
}

const TimeSelect = ({
  id, label, value, shown, placeholder, options, disabled, invalid, describedBy, onChange,
}: {
  id: string
  label: string
  value: string
  shown: string
  placeholder: string
  options: { value: string; label: string }[]
  disabled: boolean
  invalid: boolean
  describedBy: string | undefined
  onChange: (value: string) => void
}) => (
  <div className="departure-time">
    <label id={`${id}-name`} htmlFor={id}>{label}</label>
    <Select value={value} disabled={disabled || !options.length} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        aria-labelledby={`trip-departureStart-label ${id}-name`}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      >
        <SelectValue placeholder={shown || placeholder}>{value ? shown : undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-[min(18rem,var(--radix-select-content-available-height))]">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
)

const OccurrenceChoice = ({
  name, title, value, zone, selected, onChange,
}: {
  name: string
  title: string
  value: string
  zone: string
  selected: DepartureOccurrence | undefined
  onChange: (occurrence: DepartureOccurrence) => void
}) => {
  const choices = repeatedChoices(value, zone)
  if (!choices.length) return null
  return (
    <fieldset className="departure-occurrence">
      <legend>Which {title} pickup time?</legend>
      <p className="field-help">Clocks repeat this local time. Choose the intended occurrence.</p>
      <div className="ride-ask-choices">
        {choices.map((choice, index) => (
          <label className="ride-ask-choice" key={choice.occurrence}>
            <input type="radio" name={name} checked={selected === choice.occurrence} onChange={() => onChange(choice.occurrence)} />
            <strong>{index === 0 ? "First" : "Second"} occurrence</strong>
            <span>UTC{choice.offset}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Day, time and pickup window choices limited to what the trip kind allows. */
export const DeparturePicker = ({ value, onChange, disabled, errors }: PickerProps) => {
  const zone = tripTimeZone(value)
  const now = useMinuteClock()
  const startAt = departureStartAt(value)
  const endAt = departureEndAt(value)
  const range = departureRange(value.kind, now)
  const days = useMemo(
    () => departureDays(zone, departureRange(value.kind, now), startAt),
    [zone, value.kind, now, startAt],
  )
  const saved = splitDeparture(value.departureStart)
  const activeDay = days.find((day) => day.day === saved?.day) ?? (saved ? undefined : days[0])
  const slots = (activeDay ?? days[0])?.slots ?? []
  const hours = [...new Set(slots.map((slot) => slot.hour))]
  const inHour = (hour: string) => slots.filter((slot) => slot.hour === hour)
  const hourSlots = saved && activeDay ? inHour(saved.hour) : []
  // A saved time outside the list must not block choosing the same hour again.
  const hourValue = saved && activeDay && hourSlots.length ? saved.hour : ""
  const minuteValue = saved && hourSlots.some((slot) => slot.minute === saved.minute) ? saved.minute : ""

  const choose = (slot: DepartureSlot | undefined) => {
    if (slot) onChange(withSlot(value, slot))
  }

  const unavailable = !!saved && startAt !== null && (startAt < range.first || startAt > range.last)
  const startHint = unavailable
    ? "This time is no longer available. Choose another day or time."
    : saved && !startAt && !repeatedChoices(value.departureStart, zone).length
      ? "This time doesn’t exist in this timezone. Choose another time."
      : ""
  const startHelp = errors.departureStart || startHint ? "trip-departureStart-help" : undefined

  const length = windowMinutes(value)
  const custom = length !== null && length > 0 && length <= MAX_WINDOW_MINUTES && !WINDOW_OPTIONS.includes(length)
  const lengths = custom ? [...WINDOW_OPTIONS, length].sort((a, b) => a - b) : WINDOW_OPTIONS
  const canSetWindow = startAt !== null || repeatedChoices(value.departureStart, zone).length > 0
  const summary = startAt !== null && endAt !== null && endAt >= startAt
    ? pickupWindow(new Date(startAt).toISOString(), new Date(endAt).toISOString(), zone)
    : ""

  return (
    <div className="departure-picker">
      <div className="departure-group" role="group" aria-labelledby="trip-departureStart-label">
        <span id="trip-departureStart-label" className="departure-label">
          <Icon name="calendar" size="sm" />
          Earliest pickup
        </span>
        <div className="ride-ask-choices departure-days" role="radiogroup" aria-label="Pickup day">
          {saved && !activeDay && (
            <label className="ride-ask-choice ride-ask-tile is-disabled">
              <input type="radio" name="departure-day" checked disabled readOnly />
              <strong>{dayLabel(saved.day, zone, now).name}</strong>
              <span>{dayLabel(saved.day, zone, now).date}</span>
            </label>
          )}
          {days.map(({ day, slots: daySlots }) => {
            const { name, date } = dayLabel(day, zone, now)
            return (
              <label className="ride-ask-choice ride-ask-tile" key={day}>
                <input
                  type="radio"
                  name="departure-day"
                  aria-label={`${name}, ${date}`}
                  checked={saved?.day === day}
                  onChange={() => choose(closestSlot(daySlots, saved ? `T${saved.hour}:${saved.minute}` : undefined))}
                />
                <strong>{name}</strong>
                <span>{date}</span>
              </label>
            )
          })}
        </div>
        <div className="departure-times">
          <TimeSelect
            id="trip-departureStart"
            label="Hour"
            value={hourValue}
            shown={saved ? hourLabel(saved.hour) : ""}
            placeholder="Hour"
            options={hours.map((hour) => ({ value: hour, label: hourLabel(hour) }))}
            disabled={disabled}
            invalid={!!errors.departureStart}
            describedBy={startHelp}
            onChange={(hour) => choose(closestSlot(inHour(hour), saved ? `:${saved.minute}` : undefined))}
          />
          <TimeSelect
            id="trip-departureStart-minute"
            label="Time"
            value={minuteValue}
            shown={saved ? clockLabel(saved.hour, saved.minute) : ""}
            placeholder="Time"
            options={hourSlots.map((slot) => ({ value: slot.minute, label: clockLabel(slot.hour, slot.minute) }))}
            disabled={disabled}
            invalid={!!errors.departureStart}
            describedBy={startHelp}
            onChange={(minute) => choose(hourSlots.find((slot) => slot.minute === minute))}
          />
        </div>
        <Help id="trip-departureStart" error={errors.departureStart}>{startHint}</Help>
        <OccurrenceChoice
          name="departureStartOccurrence"
          title="earliest"
          value={value.departureStart}
          zone={zone}
          selected={value.departureStartOccurrence}
          onChange={(occurrence) => onChange(withDeparture(value, value.departureStart, occurrence))}
        />
      </div>

      <div className="departure-group">
        <span id="trip-departureEnd-label" className="departure-label">
          <Icon name="clock" size="sm" />
          Latest pickup
        </span>
        <div
          id="trip-departureEnd"
          className="ride-ask-choices departure-windows"
          role="radiogroup"
          aria-labelledby="trip-departureEnd-label"
          aria-invalid={!!errors.departureEnd}
          aria-describedby="trip-departureEnd-help"
          tabIndex={-1}
          onFocus={(event) => {
            if (event.target !== event.currentTarget) return
            const radios = [...event.currentTarget.querySelectorAll<HTMLInputElement>("input:enabled")]
            ;(radios.find((radio) => radio.checked) ?? radios[0])?.focus({ preventScroll: true })
          }}
        >
          {lengths.map((minutes) => (
            <label className="ride-ask-choice ride-ask-tile" key={minutes}>
              <input
                type="radio"
                name="departure-window"
                aria-label={`${minutes} minutes after earliest pickup`}
                aria-describedby="trip-departureEnd-help"
                checked={length === minutes}
                disabled={!canSetWindow}
                onChange={() => onChange(withWindow(value, minutes))}
              />
              <strong>+{minutes}</strong>
              <span>min</span>
              <Icon name="check" size="sm" className="departure-check" />
            </label>
          ))}
        </div>
        <Help id="trip-departureEnd" error={errors.departureEnd}>
          {summary || "How long after your earliest pickup you can wait."}
        </Help>
        <OccurrenceChoice
          name="departureEndOccurrence"
          title="latest"
          value={value.departureEnd}
          zone={zone}
          selected={value.departureEndOccurrence}
          onChange={(occurrence) => onChange({ ...value, departureEndOccurrence: occurrence })}
        />
      </div>
    </div>
  )
}
