import { z } from "zod"
import {
  routePreviewSchema,
  scheduleDetailsSchema,
  scheduleResultSchema,
  scheduledListingsSchema,
  scheduledMatchesSchema,
  activationListSchema,
  activationViewSchema,
  activationSummarySchema,
  activationProposeSchema,
  activationDecisionSchema,
  scheduleUpdateSchema,
  type ScheduleDetails,
  type ScheduleUpdate,
} from "@costride/shared"
import { PoolsApi } from "./pools"

export class SchedulesApi extends PoolsApi {
  async previewSchedule(details: ScheduleDetails, signal: AbortSignal) {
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
    return scheduledMatchesSchema.parse(
      await this.request(`scheduled-pools/${z.uuid().parse(id)}/matches`, {
        signal,
      }),
    )
  }
  async activationProposals(listingId: string, signal: AbortSignal) {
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