import { z } from "zod"
import { myProfileSchema } from "../../contracts/profiles"
import { phoneE164Schema } from "../../contracts/schemas"
import { apiUrl, sendRequest, type RequestOptions } from "./http"
import {
  clearAuthSession,
  writeAuthSession,
} from "../auth/persist"
import { isDemoMode } from "../demo/mode"

import { ApiError } from "./errors"
export { ApiError, errorText, isUncertainMutation } from "./errors"

export class RiderApiClient {
  protected token: string | undefined
  private initialProfile?: Promise<Response>
  generation = 0
  expiresAt = 0
  clear() {
    this.initialProfile = undefined
    this.generation++
    this.token = undefined
    this.expiresAt = 0
    if (!isDemoMode()) clearAuthSession()
  }
  /** Restore a Bearer session (localStorage bootstrap or demo). */
  restoreSession(token: string, expiresAt: number, profile?: Promise<Response>) {
    this.initialProfile = profile
    this.token = token
    this.expiresAt = expiresAt
  }
  sessionToken() {
    return this.token
  }
  // Never send a command under a different session if the rider signs out
  // while its validators are loading.
  protected async contracts<T>(module: Promise<T>) {
    const generation = this.generation
    const schemas = await module
    if (this.generation !== generation) throw new ApiError("ABORTED", 0)
    return schemas
  }
  protected apiUrl = apiUrl
  protected async request(
    path: string,
    options: RequestOptions = {},
  ) {
    const generation = this.generation
    if (typeof navigator !== "undefined" && !navigator.onLine)
      throw new ApiError("OFFLINE", 0)
    if (isDemoMode()) {
      if (options.signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      const { handleDemoRequest } = await import("../demo/handlers")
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
    const initial = path === "me" && !options.method && !options.signal ? this.initialProfile : undefined
    if (initial) this.initialProfile = undefined
    const response = await (initial ?? sendRequest(path, this.token, options))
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
