import { z } from "zod";
import { publicMatchCardSchema } from "./matches";
import { soloRouteSchema } from "./journeys";
import {
  poolStatusSchema,
  riderLegSchema,
  routeStopSchema,
  riderIdSchema,
} from "./schemas";

export const liveSearchResultSchema = z
  .object({
    solo: soloRouteSchema,
    matches: z.array(publicMatchCardSchema).max(5),
    indexedAt: z.iso.datetime(),
    checkedAt: z.iso.datetime(),
    validUntil: z.iso.datetime(),
    truncated: z.boolean(),
    trafficModel: z.literal("STATIC_ROAD_ESTIMATE"),
    accessVerified: z.literal(false),
  })
  .strict()
  .refine((v) => Date.parse(v.validUntil) <= Date.parse(v.checkedAt) + 30000);
export type LiveSearchResult = z.infer<typeof liveSearchResultSchema>;

export const poolCommandResultSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    status: poolStatusSchema,
  })
  .strict();

// Reads the existing membership-authorized snapshot. No public match may use it.
export const memberPoolSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  status: poolStatusSchema,
  plan_state: z.enum(["CURRENT", "NEEDS_REPLAN", "AWAITING_CONSENT"]),
  host_id: riderIdSchema,
  booker_id: riderIdSchema.nullable(),
  departure_start: z.iso.datetime(),
  departure_end: z.iso.datetime(),
  discovery_expires_at: z.iso.datetime(),
  max_seats: z.number().int().positive(),
  max_luggage_units: z.number().int().nonnegative(),
  riders: z.array(riderLegSchema).min(1).max(3),
  route_version: z.number().int().positive(),
  route: z
    .object({
      stops: z
        .array(routeStopSchema.omit({ id: true }))
        .min(2)
        .max(6),
      distanceM: z.number().finite().nonnegative(),
      durationS: z.number().finite().nonnegative(),
      geometry: z
        .array(
          z.tuple([
            z.number().min(-180).max(180),
            z.number().min(-90).max(90),
          ]),
        )
        .min(2)
        .max(20000)
        .optional(),
    })
    .nullable(),
});
export type MemberPool = z.infer<typeof memberPoolSchema>;
export const memberPoolsSchema = z
  .object({
    pools: z.array(memberPoolSchema).max(50),
  })
  .strict();
export type MemberPools = z.infer<typeof memberPoolsSchema>;

export const joinStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
  "SUPERSEDED",
]);
export const ownJoinRequestSchema = z.object({
  requestId: z.uuid(),
  poolId: z.uuid(),
  poolVersion: z.number().int().positive(),
  status: joinStatusSchema,
  expiresAt: z.iso.datetime(),
  preview: z
    .object({
      departureMs: z.number().finite(),
      rider: z
        .object({
          riderId: riderIdSchema,
          distanceM: z.number().finite().nonnegative(),
          durationS: z.number().finite().nonnegative(),
        })
        .strict(),
    })
    .nullable(),
});
export const ownJoinRequestsSchema = z
  .object({
    requests: z.array(ownJoinRequestSchema).max(50),
    truncated: z.boolean(),
  })
  .strict();
export type OwnJoinRequest = z.infer<typeof ownJoinRequestSchema>;

export const joinInboxItemSchema = z
  .object({
    requestId: z.uuid(),
    requesterName: z.string(),
    seats: z.number().int().min(1).max(2),
    luggageUnits: z.number().int().nonnegative(),
    poolVersion: z.number().int().positive(),
    status: joinStatusSchema,
    expiresAt: z.iso.datetime(),
    respondedAt: z.iso.datetime().nullable(),
  })
  .strict()
export const joinInboxSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    checkedAt: z.iso.datetime(),
    requests: z.array(joinInboxItemSchema).max(50),
    truncated: z.boolean(),
  })
  .strict()
export type JoinInboxItem = z.infer<typeof joinInboxItemSchema>
export type JoinInboxData = z.infer<typeof joinInboxSchema>
export const joinReviewSchema = z
  .object({
    requestId: z.uuid(),
    poolId: z.uuid(),
    poolVersion: z.number().int().positive(),
    currentVersion: z.number().int().positive(),
    role: z.enum(["HOST", "MEMBER"]),
    status: joinStatusSchema,
    expiresAt: z.iso.datetime(),
    checkedAt: z.iso.datetime(),
    accepting: z.boolean(),
    requesterId: riderIdSchema,
    preferences: z
      .object({ womenOnly: z.boolean(), verifiedOnly: z.boolean() })
      .strict(),
    capacity: z
      .object({
        seats: z.number().int().positive(),
        luggageUnits: z.number().int().nonnegative(),
      })
      .strict(),
    riders: z
      .array(
        z
          .object({
            id: riderIdSchema,
            displayName: z.string(),
            contactShared: z.boolean(),
            seats: z.number().int().min(1).max(2),
            luggageUnits: z.number().int().nonnegative(),
            soloDistanceM: z.number().finite().nonnegative(),
            soloDurationS: z.number().finite().nonnegative(),
            currentDistanceM: z.number().finite().nonnegative().nullable(),
            currentDurationS: z.number().finite().nonnegative().nullable(),
            proposedDistanceM: z.number().finite().nonnegative().nullable(),
            proposedDurationS: z.number().finite().nonnegative().nullable(),
            consent: z.enum(["ACCEPT", "DECLINE"]).nullable(),
            needsConsent: z.boolean(),
          })
          .strict(),
      )
      .min(2)
      .max(4),
    plan: z
      .object({
        stops: z.array(routeStopSchema).min(2).max(6),
        departureMs: z.number().finite(),
        distanceM: z.number().finite().nonnegative(),
        durationS: z.number().finite().nonnegative(),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type JoinReview = z.infer<typeof joinReviewSchema>;
export const joinDecisionResultSchema = z.object({
  requestId: z.uuid(),
  poolVersion: z.number().int().positive(),
  status: z.enum(["ACCEPTED", "DECLINED", "AWAITING_CONSENT"]).optional(),
  decision: z.enum(["ACCEPT", "DECLINE"]).optional(),
});
