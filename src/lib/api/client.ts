import { z } from "zod"
import { myProfileSchema, phoneE164Schema } from "@costride/shared"
import { getPublicApiOrigin } from "../api-origin"
import {
  clearAuthSession,
  writeAuthSession,
} from "../auth/persist"
import { handleDemoRequest } from "../demo/handlers"
import { isDemoMode } from "../demo/mode"

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
  }
}

// A browser known to be offline never sent this attempt. An earlier attempt
// may still be uncertain, so keep its original command key in that case.
export function isUncertainMutation(error: unknown, previouslyUncertain = false) {
  if (!(error instanceof ApiError)) return true
  if (error.code === "OFFLINE") return previouslyUncertain
  return error.status === 0 || error.status >= 500
}

export class RiderApiClient {
  protected token: string | undefined
  generation = 0
  expiresAt = 0
  clear() {
    this.generation++
    this.token = undefined
    this.expiresAt = 0
    if (!isDemoMode()) clearAuthSession()
  }
  /** Restore a Bearer session (localStorage bootstrap or demo). */
  restoreSession(token: string, expiresAt: number) {
    this.token = token
    this.expiresAt = expiresAt
  }
  sessionToken() {
    return this.token
  }
  protected apiUrl(path: string) {
    return `${getPublicApiOrigin()}/api/${path}`
  }
  protected async request(
    path: string,
    options: {
      method?: string
      body?: unknown
      key?: string
      signal?: AbortSignal
    } = {},
  ) {
    const generation = this.generation
    if (typeof navigator !== "undefined" && !navigator.onLine)
      throw new ApiError("OFFLINE", 0)
    if (isDemoMode()) {
      if (options.signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      const raw = await handleDemoRequest(path, {
        method: options.method,
        body: options.body,
        signal: options.signal,
      })
      if (options.signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      return raw
    }
    const timeout = new AbortController()
    // Live match search can fan out several OSRM ordered routes.
    const timeoutMs = path === "routes/search" ? 25000 : 12000
    const timer = setTimeout(() => timeout.abort(), timeoutMs)
    const parts = [timeout.signal]
    if (options.signal) parts.unshift(options.signal)
    const signal =
      typeof AbortSignal.any === "function"
        ? AbortSignal.any(parts)
        : timeout.signal
    let response: Response
    try {
      response = await fetch(this.apiUrl(path), {
        method: options.method ?? "GET",
        signal,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        headers: {
          // Free ngrok serves an HTML interstitial for browser GETs unless skipped.
          "ngrok-skip-browser-warning": "1",
          ...(options.body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(options.key ? { "Idempotency-Key": options.key } : {}),
        },
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
      })
    } catch {
      throw new ApiError(
        options.signal?.aborted ? "ABORTED" : "NETWORK_UNCERTAIN",
        0,
      )
    } finally {
      clearTimeout(timer)
    }
    if (options.signal?.aborted || generation !== this.generation)
      throw new ApiError("ABORTED", 0)
    if (response.status === 204) return undefined
    const raw: unknown = await response.json().catch(() => undefined)
    if (options.signal?.aborted || generation !== this.generation)
      throw new ApiError("ABORTED", 0)
    if (!response.ok) {
      const error = z
        .object({ error: z.object({ code: z.string() }) })
        .safeParse(raw)
      throw new ApiError(
        error.success ? error.data.error.code : "SERVICE_UNAVAILABLE",
        response.status,
      )
    }
    return raw
  }
  async requestOtp(phone: string, signal: AbortSignal) {
    phoneE164Schema.parse(phone)
    await this.request("auth/otp/request", {
      method: "POST",
      body: { phone },
      signal,
    })
  }
  async verifyOtp(phone: string, code: string, signal: AbortSignal) {
    phoneE164Schema.parse(phone)
    this.clear()
    const generation = this.generation
    const result = z
      .object({
        token: z.string().regex(/^[\w-]{43}$/),
        expiresAt: z.iso.datetime(),
      })
      .parse(
        await this.request("auth/otp/verify", {
          method: "POST",
          body: { phone, code },
          signal,
        }),
      )
    if (signal.aborted || generation !== this.generation)
      throw new ApiError("ABORTED", 0)
    this.token = result.token
    this.expiresAt = Date.parse(result.expiresAt)
    if (!isDemoMode())
      writeAuthSession({ token: this.token, expiresAt: this.expiresAt })
  }
  async me(signal?: AbortSignal) {
    return myProfileSchema.parse(
      await this.request("me", signal ? { signal } : {}),
    )
  }
  async logout(signal: AbortSignal) {
    try {
      await this.request("auth/logout", { method: "POST", signal })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
    }
    this.clear()
  }
}

export function errorText(error: unknown): string {
  if (!(error instanceof ApiError))
    return "We couldn’t read the response. Please try again."
  if (error.code === "OFFLINE")
    return "You’re offline. Connect to the internet and try again."
  if (error.status === 401 && !["INVALID_OTP", "OTP_EXPIRED"].includes(error.code))
    return "Your session has expired. Sign in again to continue."
  const routeErrors: Record<string, string> = {
    DISCOVERY_UNAVAILABLE:
      "Live matching is temporarily unavailable. This does not mean there are no co-riders. Your ride details are unchanged; try searching again.",
    POOL_VERSION_CONFLICT:
      "This pool changed. Search again and review the updated route before requesting to join.",
    POOL_UNAVAILABLE:
      "This pool is no longer accepting requests. Search again for current matches.",
    REPLAN_REQUIRED:
      "The riders need to agree a new route before accepting anyone else. Search again for current matches.",
    REQUEST_PENDING:
      "You already have a request for this pool. Open My rides to see its current status.",
    REQUEST_EXPIRED:
      "This request expired. Search again to review a fresh proposal.",
    PLAN_EXPIRED:
      "The proposed route is out of date. Search again before requesting to join.",
    ACTIVE_MEMBERSHIP_EXISTS:
      "That ride action conflicts with another active membership. Open My rides to review it.",
    ALREADY_MEMBER:
      "You are already a member. Open My rides for the current ride.",
    RIDER_INELIGIBLE:
      "This match is no longer available to you. Search again for current rides.",
    SCHEDULE_CONFLICT:
      "This trip overlaps a scheduled commitment. Choose another pickup window.",
    INVALID_SCHEDULE:
      "Choose a scheduled pickup between 30 minutes and 12 hours from now, with a window no longer than 30 minutes.",
    SCHEDULE_VERSION_CONFLICT:
      "This schedule changed in another session. Refresh and review the saved details before trying again.",
    SCHEDULE_UNAVAILABLE:
      "This scheduled trip has expired, been cancelled or already activated. Refresh My rides for its latest status.",
    INVALID_DEPARTURE:
      "Your pickup window is no longer valid. Choose a time within the next 30 minutes and try again.",
    CAPACITY_EXCEEDED:
      "The pilot supports up to 4 luggage units. Reduce the luggage or arrange a suitable cab separately.",
    PREFERENCE_INELIGIBLE:
      "Your profile no longer meets these ride preferences. Update your profile or turn off the affected preference.",
    OUTSIDE_SERVICE_AREA:
      "A selected pin is outside the service area. Edit your pickup or destination and confirm it again.",
    UNROUTABLE_PINS:
      "No driving route connects these pins. Choose reachable pickup and destination points on the correct road or terminal access lane.",
    ROUTE_REVIEW_REQUIRED:
      "A pin is too far from a usable road, or its road position needs review. Edit and confirm your pickup or destination.",
    ROUTING_UNAVAILABLE:
      "Road routing is unavailable. Your pins and ride details are unchanged; retry when the connection recovers.",
    ROUTING_BUDGET_EXCEEDED:
      "Route checks took too long. Your ride details are unchanged; try again shortly.",
    BOOKING_RECONCILIATION_REQUIRED:
      "Resolve cab booking before changing who is in this pool.",
    BOOKER_REQUIRED: "Only the assigned booker can do this.",
    EARLY_ARRIVAL:
      "Pickup arrival can be marked only after the agreed window starts.",
    PICKUP_TIMER_STALE: "The pickup timer changed. Refresh and review before retrying.",
    NO_SHOW_PREMATURE: "Wait for the pickup deadline before removing a rider.",
    BOOKING_UNAVAILABLE: "Booking is not available for this pool right now.",
    INVALID_OTP: "That code didn’t work. Check the SMS and try again.",
    OTP_EXPIRED: "That code expired. Request a new one.",
    OTP_RATE_LIMITED: "Too many code requests. Wait a moment, then try again.",
    RECEIPTS_UNAVAILABLE:
      "Receipt storage is temporarily unavailable. You can still submit a fare without a file.",
    TRANSFER_UNAVAILABLE:
      "Booking transfer is not available for that rider right now. Refresh and try again.",
    REALTIME_UNAVAILABLE:
      "Live chat and location sharing are temporarily unavailable.",
    PLACES_UNAVAILABLE:
      "Place search is temporarily unavailable. Try again shortly.",
    INVALID_BLOCK: "You cannot block that rider.",
  }
  if (routeErrors[error.code]) return routeErrors[error.code]!
  if (error.status === 403)
    return "This action isn’t available for your account."
  if (error.code === "PROFILE_COMMITMENT_CONFLICT")
    return "Your profile is linked to a women-only ride or schedule. Leave that ride or change the schedule before updating this field."
  if (error.code === "PROFILE_VERSION_CONFLICT")
    return "Your profile changed in another session. Review the latest saved version before saving."
  if (error.status === 429)
    return "Too many attempts. Wait a moment, then try again."
  if (error.code === "NETWORK_UNCERTAIN")
    return "We couldn’t confirm the result. Check your connection and try again."
  if (error.code === "INVALID_INPUT")
    return "Some trip details could not be saved. Check pickup, drop-off and ride options, then try again."
  return "Sparo is temporarily unavailable. Try again shortly."
}
