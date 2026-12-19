import { z } from "zod"
import { routePreviewSchema } from "../../contracts/journeys"
import type { ScheduleDetails, ScheduleUpdate, activationProposeSchema } from "../../contracts/scheduled"
import { PoolsApi } from "./pools"

export class SchedulesApi extends PoolsApi {
  async previewSchedule(details: ScheduleDetails, signal: AbortSignal) {
    const { scheduleDetailsSchema } = await this.contracts(import("../../contracts/scheduled"))
    return routePreviewSchema.parse(
      await this.request("scheduled-pools/preview", {
        method: "POST",
        body: scheduleDetailsSchema.parse(details),
        signal,
      }),
    )
  }
  async createSchedule(
    details: ScheduleDetails,
    key: string,
    signal: AbortSignal,
  ) {
    const { scheduleDetailsSchema, scheduleResultSchema } = await this.contracts(import("../../contracts/scheduled"))
    return scheduleResultSchema.parse(
      await this.request("scheduled-pools", {
        method: "POST",
        body: scheduleDetailsSchema.parse(details),
        key,
        signal,
      }),
    )
  }
  async schedules(signal: AbortSignal) {
    const { scheduledListingsSchema } = await this.contracts(import("../../contracts/scheduled"))
    return scheduledListingsSchema.parse(
      await this.request("scheduled-pools", { signal }),
    )
  }
  async cancelSchedule(
    id: string,
    expectedVersion: number,
    key: string,
    signal: AbortSignal,
  ) {
    return this.updateSchedule(
      id,
      { action: "CANCEL", expectedVersion },
      key,
      signal,
    )
  }
  async updateSchedule(
    id: string,
    body: ScheduleUpdate,
    key: string,
    signal: AbortSignal,
  ) {
    const { scheduleResultSchema, scheduleUpdateSchema } = await this.contracts(import("../../contracts/scheduled"))
    return scheduleResultSchema.parse(
      await this.request(`scheduled-pools/${z.uuid().parse(id)}`, {
        method: "PATCH",
        body: scheduleUpdateSchema.parse(body),
        key,
        signal,
      }),
    )
  }
  async scheduleMatches(id: string, signal: AbortSignal) {
    const { scheduledMatchesSchema } = await this.contracts(import("../../contracts/match-results"))
    return scheduledMatchesSchema.parse(
      await this.request(`scheduled-pools/${z.uuid().parse(id)}/matches`, {
        signal,
      }),
    )
  }
  async activationProposals(listingId: string, signal: AbortSignal) {
    const { activationListSchema } = await this.contracts(import("../../contracts/scheduled"))
    return activationListSchema.parse(
      await this.request(
        `scheduled-pools/${z.uuid().parse(listingId)}/activation-proposals`,
        { signal },
      ),
    )
  }
  async proposeActivation(
    listingId: string,
    body: z.infer<typeof activationProposeSchema>,
    key: string,
    signal: AbortSignal,
  ) {
    const { activationSummarySchema, activationProposeSchema } = await this.contracts(import("../../contracts/scheduled"))
    return activationSummarySchema.parse(
      await this.request(
        `scheduled-pools/${z.uuid().parse(listingId)}/activation-proposals`,
        {
          method: "POST",
          body: activationProposeSchema.parse(body),
          key,
          signal,
        },
      ),
    )
  }
  async viewActivation(proposalId: string, signal: AbortSignal) {
    const { activationViewSchema } = await this.contracts(import("../../contracts/scheduled"))
    return activationViewSchema.parse(
      await this.request(
        `activation-proposals/${z.uuid().parse(proposalId)}`,
        { signal },
      ),
    )
  }
  async respondActivation(
    proposalId: string,
    decision: "ACCEPT" | "DECLINE",
    key: string,
    signal: AbortSignal,
  ) {
    const { activationSummarySchema, activationDecisionSchema } = await this.contracts(import("../../contracts/scheduled"))
    return activationSummarySchema.parse(
      await this.request(
        `activation-proposals/${z.uuid().parse(proposalId)}/respond`,
        {
          method: "POST",
          body: activationDecisionSchema.parse({ decision }),
          key,
          signal,
        },
      ),
    )
  }
}