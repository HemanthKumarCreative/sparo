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
} from "@costride/shared"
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
    return this.request("blocks", {
      method: "POST",
      body: { subjectId },
      key,
      ...(signal ? { signal } : {}),
    })
  }
  async unblock(subjectId: string, key: string, signal?: AbortSignal) {
    return this.request(`blocks/${subjectId}`, {
      method: "DELETE",
      key,
      ...(signal ? { signal } : {}),
    })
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