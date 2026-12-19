import { z } from "zod"
import { tripRequestSchema } from "../../contracts/schemas"
import { type TripRequestData } from "../../contracts/journeys"
import {
  poolCommandResultSchema,
  memberPoolSchema,
  memberPoolsSchema,
  ownJoinRequestSchema,
  ownJoinRequestsSchema,
  joinInboxSchema,
  joinReviewSchema,
  joinDecisionResultSchema,
} from "../../contracts/live"
import {
  chatHistorySchema,
  chatMessageSchema,
  chatSendSchema,
  locationUpdateSchema,
  peerLocationsSchema,
  type ChatSend,
  type LocationUpdate,
} from "../../contracts/realtime"
import { PlacesApi } from "./places"

export class PoolsApi extends PlacesApi {
  async createPool(trip: TripRequestData, key: string, signal: AbortSignal) {
    return poolCommandResultSchema.parse(
      await this.request("pools", {
        method: "POST",
        body: tripRequestSchema.parse(trip),
        key,
        signal,
      }),
    )
  }
  async myPools(signal: AbortSignal) {
    return memberPoolsSchema.parse(
      await this.request("me/pools", { signal }),
    )
  }
  async pool(id: string, signal: AbortSignal) {
    return memberPoolSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}`, { signal }),
    )
  }
  async poolChat(id: string, signal?: AbortSignal) {
    return chatHistorySchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/chat`, {
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async sendPoolChat(
    id: string,
    body: Omit<ChatSend, "poolId">,
    signal?: AbortSignal,
  ) {
    return chatMessageSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/chat`, {
        method: "POST",
        body: chatSendSchema.parse({ ...body, poolId: z.uuid().parse(id) }),
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async poolLocations(id: string, signal?: AbortSignal) {
    return peerLocationsSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/locations`, {
        ...(signal ? { signal } : {}),
      }),
    )
  }
  async updatePoolLocation(
    id: string,
    body: Omit<LocationUpdate, "poolId">,
    signal?: AbortSignal,
  ) {
    return z
      .object({
        throttled: z.boolean(),
        peer: peerLocationsSchema.shape.peers.element.nullable(),
      })
      .parse(
        await this.request(`pools/${z.uuid().parse(id)}/locations`, {
          method: "POST",
          body: locationUpdateSchema.parse({
            ...body,
            poolId: z.uuid().parse(id),
          }),
          ...(signal ? { signal } : {}),
        }),
      )
  }
  async cancelPool(
    id: string,
    expectedVersion: number,
    key: string,
    signal: AbortSignal,
  ) {
    return poolCommandResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/cancel`, {
        method: "POST",
        body: { expectedVersion },
        key,
        signal,
      }),
    )
  }
  async requestJoin(
    poolId: string,
    expectedVersion: number,
    trip: TripRequestData,
    key: string,
    signal: AbortSignal,
  ) {
    return ownJoinRequestSchema.parse(
      await this.request(`pools/${z.uuid().parse(poolId)}/join-requests`, {
        method: "POST",
        body: { expectedVersion, trip: tripRequestSchema.parse(trip) },
        key,
        signal,
      }),
    )
  }
  async ownJoinRequests(signal: AbortSignal) {
    return ownJoinRequestsSchema.parse(
      await this.request("me/join-requests", { signal }),
    )
  }
  async invitePreview(poolId: string, signal: AbortSignal) {
    return z
      .object({
        poolId: z.uuid(),
        version: z.number().int().positive(),
        participants: z.number().int().nonnegative(),
        departureWindow: z.object({
          start: z.iso.datetime(),
          end: z.iso.datetime(),
        }),
        preferences: z.object({
          womenOnly: z.boolean(),
          verifiedContactOnly: z.boolean(),
        }),
        requiresRouteCheck: z.literal(true),
        quoteType: z.literal("UNAVAILABLE"),
      })
      .parse(
        await this.request(`pools/${z.uuid().parse(poolId)}/invite`, {
          signal,
        }),
      )
  }
  async joinInbox(poolId: string, signal: AbortSignal) {
    return joinInboxSchema.parse(
      await this.request(`pools/${z.uuid().parse(poolId)}/join-requests`, {
        signal,
      }),
    )
  }
  async viewJoinRequest(requestId: string, signal: AbortSignal) {
    return ownJoinRequestSchema.parse(
      await this.request(`join-requests/${z.uuid().parse(requestId)}`, {
        signal,
      }),
    )
  }
  async reviewJoin(requestId: string, signal: AbortSignal) {
    return joinReviewSchema.parse(
      await this.request(`join-requests/${z.uuid().parse(requestId)}/review`, {
        signal,
      }),
    )
  }
  async decideJoin(
    requestId: string,
    role: "HOST" | "MEMBER",
    expectedVersion: number,
    decision: "ACCEPT" | "DECLINE",
    key: string,
    signal: AbortSignal,
  ) {
    return joinDecisionResultSchema.parse(
      await this.request(
        `join-requests/${z.uuid().parse(requestId)}/${role === "HOST" ? "respond" : "consents"}`,
        { method: "POST", body: { expectedVersion, decision }, key, signal },
      ),
    )
  }
  async leavePool(
    id: string,
    expectedVersion: number,
    reason: string,
    key: string,
    signal: AbortSignal,
  ) {
    return poolCommandResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/leave`, {
        method: "POST",
        body: { expectedVersion, reason },
        key,
        signal,
      }),
    )
  }
  async replanPool(
    id: string,
    expectedVersion: number,
    rematch: boolean,
    key: string,
    signal: AbortSignal,
  ) {
    return poolCommandResultSchema
      .extend({
        planState: z.enum(["CURRENT", "NEEDS_REPLAN", "AWAITING_CONSENT"]),
        routeVersion: z.number().int().positive().optional(),
      })
      .parse(
        await this.request(`pools/${z.uuid().parse(id)}/replan`, {
          method: "POST",
          body: { expectedVersion, rematch },
          key,
          signal,
        }),
      )
  }
  async planConsent(
    id: string,
    expectedVersion: number,
    routeVersion: number,
    decision: "ACCEPT" | "DECLINE",
    key: string,
    signal: AbortSignal,
  ) {
    return poolCommandResultSchema
      .extend({
        planState: z.enum(["CURRENT", "NEEDS_REPLAN", "AWAITING_CONSENT"]),
        routeVersion: z.number().int().positive(),
      })
      .parse(
        await this.request(`pools/${z.uuid().parse(id)}/plan-consents`, {
          method: "POST",
          body: { expectedVersion, routeVersion, decision },
          key,
          signal,
        }),
      )
  }
}