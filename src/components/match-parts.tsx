import type { PublicMatchCard } from "@costride/shared"
import { companyLabel, luggageLabel, pickupMoment, scheduleWindow, seatsLabel } from "../lib/schedule-review"

type Window = { start: string; end: string }

export const matchMinutes = (seconds: number) => Math.ceil(seconds / 60)
export const matchDistance = (metres: number) => `${(metres / 1000).toFixed(1)} km`
export const countOf = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** How a ride's departure compares with the rider's own. */
export const departureGap = (ride: Window, own: Window) => {
  const gap = Math.round((Date.parse(ride.start) - Date.parse(own.start)) / 60_000)
  if (gap === 0) return "same as your time"
  return `${Math.abs(gap)} min ${gap < 0 ? "earlier" : "later"} than yours`
}

export const windowLabel = ({ start, end }: Window, timeZone: string, now?: number) => {
  const { time, date } = scheduleWindow(start, end, timeZone, now)
  return `${time} · ${date}`
}

export const partyLabel = (trip: { seatsNeeded: number; luggageUnits: number; womenOnly: boolean; verifiedOnly: boolean }) =>
  [
    seatsLabel(trip.seatsNeeded),
    luggageLabel(trip.luggageUnits),
    ...(trip.womenOnly ? [companyLabel(trip)] : []),
    ...(trip.verifiedOnly ? ["Phone-verified only"] : []),
  ].join(" · ")

export const FitBadge = ({ percent }: { percent: number }) => (
  <span className="match-fit-badge">{percent}% fit</span>
)

/** Pickup time leads, with the fit beside it. */
export const MatchHeadline = ({ at, timeZone, percent, note, rank }: {
  at: string
  timeZone: string
  percent: number
  note: string
  rank?: string
}) => {
  const { time, day } = pickupMoment(at, timeZone)
  const when = /^(Today|Tomorrow|Yesterday)$/.test(day) ? day.toLowerCase() : day
  return (
    <div className="match-result-top">
      <p className="match-result-when">
        <strong>{time}</strong>{" "}
        <span>Pickup {when} · {note}</span>
      </p>
      <p className="match-result-fit">
        <FitBadge percent={percent} />
        {rank && <span className="match-result-rank">{rank}</span>}
      </p>
    </div>
  )
}

export const MatchStats = ({ match }: { match: Pick<PublicMatchCard, "addedSeconds" | "inVehicleDistanceM" | "capacity"> }) => (
  <dl className="match-result-stats">
    <div>
      <dt>Added drive</dt>
      <dd>+{matchMinutes(match.addedSeconds)} min</dd>
    </div>
    <div>
      <dt>Your distance</dt>
      <dd>{matchDistance(match.inVehicleDistanceM)}</dd>
    </div>
    <div>
      <dt>Seats free</dt>
      <dd>{match.capacity.seatsAvailableOnYourLeg}</dd>
    </div>
  </dl>
)
