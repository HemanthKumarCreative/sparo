import type { ScheduleDetails, ScheduledListing } from "@costride/shared"
import { ApiError } from "./api/errors"

export const scheduleLabels: Record<ScheduledListing["status"], string> = {
  OPEN: "Scheduled",
  RECONFIRMED: "Ready to activate",
  ACTIVATED: "Activated",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

export type ScheduleFix = "when" | "bags" | "people" | "pickup" | "drop" | "rides"

export type ScheduleRecovery = {
  fixes: ScheduleFix[]
  /** The same request may succeed later. */
  retry: boolean
}

export const scheduleFixLabels: Record<ScheduleFix, string> = {
  when: "Change time",
  bags: "Edit luggage",
  people: "Edit co-riders",
  pickup: "Edit pickup",
  drop: "Edit destination",
  rides: "My rides",
}

export const isPinProblem = (code: string) =>
  ["OUTSIDE_SERVICE_AREA", "UNROUTABLE_PINS", "ROUTE_REVIEW_REQUIRED"].includes(code)

export const scheduleRecovery = (error: unknown): ScheduleRecovery => {
  if (!(error instanceof ApiError)) return { fixes: [], retry: true }
  const { code, status } = error
  if (code === "SCHEDULE_CONFLICT") return { fixes: ["when", "rides"], retry: false }
  if (code === "INVALID_SCHEDULE" || code === "INVALID_DEPARTURE") return { fixes: ["when"], retry: false }
  if (code === "CAPACITY_EXCEEDED") return { fixes: ["bags"], retry: false }
  if (code === "PREFERENCE_INELIGIBLE") return { fixes: ["people"], retry: false }
  if (isPinProblem(code)) return { fixes: ["pickup", "drop"], retry: false }
  if (code === "ACTIVE_MEMBERSHIP_EXISTS" || code === "ALREADY_MEMBER") return { fixes: ["rides"], retry: false }
  return { fixes: [], retry: code === "OFFLINE" || status === 429 || status >= 500 }
}

/** The values an error depends on. Changing them makes the error stale. */
export const scheduleFixSubject = (fixes: ScheduleFix[], { trip }: ScheduleDetails) => {
  const [fix] = fixes
  if (fix === "when") return JSON.stringify(trip.departureWindow)
  if (fix === "bags") return String(trip.luggageUnits)
  if (fix === "people") return JSON.stringify([trip.womenOnly, trip.verifiedOnly])
  return ""
}
