import { z } from "zod"
import {
  fareLedgerViewSchema,
  fareRevisionResultSchema,
  settlementViewSchema,
  paymentMutationResultSchema,
  upiPayloadViewSchema,
  reportCreateSchema,
  reportResultSchema,
  feedbackCreateSchema,
  feedbackResultSchema,
  familyLinkCreateSchema,
  familyLinkResultSchema,
  trustSummarySchema,
  deletionRequestSchema,
  deletionRequestResultSchema,
  blocksListSchema,
  blockMutationResultSchema,
  receiptUploadSchema,
  receiptViewSchema,
  defaultPolicy,
} from "@costride/shared"
import { isDemoMode } from "../demo/mode"
import { ApiError } from "./client"
import { TravelBookingApi } from "./travel-booking"

export class SettlementApi extends TravelBookingApi {
  async listBlocks(signal?: AbortSignal) {
    return blocksListSchema.parse(
      await this.request("blocks", {
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async block(subjectId: string, key: string, signal?: AbortSignal) {
    return blockMutationResultSchema.parse(
      await this.request("blocks", {
        method: "POST",
        body: { subjectId: z.uuid().parse(subjectId) },
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async unblock(subjectId: string, key: string, signal?: AbortSignal) {
    return blockMutationResultSchema.parse(
      await this.request(`blocks/${z.uuid().parse(subjectId)}`, {
        method: "DELETE",
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async createReport(body: unknown, key: string, signal?: AbortSignal) {
    return reportResultSchema.parse(
      await this.request("reports", {
        method: "POST",
        body: reportCreateSchema.parse(body),
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async createFeedback(
    poolId: string,
    body: unknown,
    key: string,
    signal?: AbortSignal,
  ) {
    return feedbackResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(poolId)}/feedback`, {
        method: "POST",
        body: feedbackCreateSchema.parse(body),
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async trustSummary(signal?: AbortSignal) {
    return trustSummarySchema.parse(
      await this.request("me/trust", {
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async createFamilyLink(
    poolId: string,
    body: unknown,
    key: string,
    signal?: AbortSignal,
  ) {
    return familyLinkResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(poolId)}/family-links`, {
        method: "POST",
        body: familyLinkCreateSchema.parse(body ?? {}),
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async revokeFamilyLink(linkId: string, key: string, signal?: AbortSignal) {
    await this.request(`family-links/${z.uuid().parse(linkId)}`, {
      method: "DELETE",
      key,
      ...(signal ? { signal } : {}),
    })
  }
  async uploadReceipt(
    poolId: string,
    body: unknown,
    signal?: AbortSignal,
  ) {
    return receiptViewSchema.parse(
      await this.request(`pools/${z.uuid().parse(poolId)}/receipts`, {
        method: "POST",
        body: receiptUploadSchema.parse(body),
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async downloadReceipt(
    poolId: string,
    receiptId: string,
    signal?: AbortSignal,
  ) {
    const generation = this.generation
    if (isDemoMode()) {
      if (signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      z.uuid().parse(poolId)
      z.uuid().parse(receiptId)
      const blob = new Blob(["Sparo demo receipt"], { type: "text/plain" })
      return { blob, contentType: "text/plain" }
    }
    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), 12000)
    const parts = [timeout.signal]
    if (signal) parts.unshift(signal)
    const combined =
      typeof AbortSignal.any === "function"
        ? AbortSignal.any(parts)
        : timeout.signal
    try {
      const response = await fetch(
        this.apiUrl(
          `pools/${z.uuid().parse(poolId)}/receipts/${z.uuid().parse(receiptId)}`,
        ),
        {
          method: "GET",
          signal: combined,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          headers: {
            "ngrok-skip-browser-warning": "1",
            ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          },
        },
      )
      if (signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      if (!response.ok) {
        const raw: unknown = await response.json().catch(() => undefined)
        const parsed = z
          .object({ error: z.object({ code: z.string() }) })
          .safeParse(raw)
        throw new ApiError(
          parsed.success ? parsed.data.error.code : "SERVICE_UNAVAILABLE",
          response.status,
        )
      }
      const blob = await response.blob()
      if (signal?.aborted || generation !== this.generation)
        throw new ApiError("ABORTED", 0)
      if (blob.size > defaultPolicy.receiptMaxBytes)
        throw new ApiError("INVALID_INPUT", 400)
      return {
        blob,
        contentType: response.headers.get("Content-Type") ?? blob.type,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(signal?.aborted ? "ABORTED" : "NETWORK_UNCERTAIN", 0)
    } finally {
      clearTimeout(timer)
    }
  }
  async requestDeletion(body: unknown, key: string, signal?: AbortSignal) {
    return deletionRequestResultSchema.parse(
      await this.request("me/deletion-request", {
        method: "POST",
        body: deletionRequestSchema.parse(body ?? {}),
        key,
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async poolFares(id: string, signal: AbortSignal) {
    return fareLedgerViewSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/fares`, { signal }),
    )
  }
  async createFareRevision(
    id: string,
    body: unknown,
    key: string,
    signal: AbortSignal,
  ) {
    return fareRevisionResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/fares`, {
        method: "POST",
        body,
        key,
        signal,
      }),
    )
  }
  async fareDecision(
    id: string,
    body: unknown,
    key: string,
    signal: AbortSignal,
  ) {
    return z
      .object({
        poolId: z.uuid(),
        version: z.number().int().positive(),
        revisionId: z.uuid(),
        status: z.string(),
      })
      .parse(
        await this.request(`pools/${z.uuid().parse(id)}/fare-decisions`, {
          method: "POST",
          body,
          key,
          signal,
        }),
      )
  }
  async poolPayments(id: string, signal: AbortSignal) {
    return settlementViewSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/payments`, { signal }),
    )
  }
  async updatePayment(
    id: string,
    body: unknown,
    key: string,
    signal: AbortSignal,
  ) {
    return paymentMutationResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/payments`, {
        method: "POST",
        body,
        key,
        signal,
      }),
    )
  }
  async paymentUpiPayload(
    poolId: string,
    obligationId: string,
    signal: AbortSignal,
  ) {
    return upiPayloadViewSchema.parse(
      await this.request(
        `pools/${z.uuid().parse(poolId)}/payments/${z.uuid().parse(obligationId)}/upi`,
        { signal },
      ),
    )
  }
}