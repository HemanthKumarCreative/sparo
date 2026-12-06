import { z } from "zod";
import { tripRequestSchema, geoPointSchema } from "./schemas";
import { publicScheduledMatchCardSchema } from "./matches";

export const scheduleDetailsSchema = z
  .object({
    trip: tripRequestSchema,
    flightNumber: z
      .string()
      .trim()
      .max(16)
      .regex(/^[A-Za-z0-9 -]*$/)
      .nullable()
      .default(null),
  })
  .strict();
export type ScheduleDetails = z.infer<typeof scheduleDetailsSchema>;
export const scheduleStatusSchema = z.enum([
  "OPEN",
  "RECONFIRMED",
  "ACTIVATED",
  "CANCELLED",
  "EXPIRED",
]);
export const scheduleResultSchema = z.object({
  listingId: z.uuid(),
  version: z.number().int().positive(),
  status: scheduleStatusSchema,
  poolId: z.uuid().optional(),
});
export const scheduledListingSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  status: scheduleStatusSchema,
  trip: tripRequestSchema,
  flight_number: z.string().nullable(),
  departure_start: z.iso.datetime(),
  departure_end: z.iso.datetime(),
  activated_pool_id: z.uuid().nullable(),
});
export type ScheduledListing = z.infer<typeof scheduledListingSchema>;
export const scheduledListingsSchema = z
  .object({
    listings: z.array(scheduledListingSchema).max(100),
    truncated: z.boolean(),
  })
  .strict();

export const scheduleUpdateSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("EDIT"),
      expectedVersion: z.number().int().positive(),
      details: scheduleDetailsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("CANCEL"),
      expectedVersion: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      action: z.literal("RECONFIRM"),
      expectedVersion: z.number().int().positive(),
    })
    .strict(),
  z
    .object({
      action: z.literal("ACTIVATE"),
      expectedVersion: z.number().int().positive(),
    })
    .strict(),
]);
export type ScheduleUpdate = z.infer<typeof scheduleUpdateSchema>;

export const scheduledMatchesSchema = z
  .object({
    listingId: z.uuid(),
    version: z.number().int().positive(),
    matches: z.array(publicScheduledMatchCardSchema).max(50),
    truncated: z.boolean(),
    requiresReconfirmation: z.boolean().optional(),
    evaluated: z.number().int().nonnegative().optional(),
  })
  .strict();

export const activationStatusSchema = z.enum([
  "PENDING",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
  "SUPERSEDED",
  "ACTIVATED",
]);
export const activationSummarySchema = z
  .object({
    proposalId: z.uuid(),
    version: z.number().int().positive(),
    status: z.string(),
    expiresAt: z.iso.datetime(),
    poolId: z.uuid().nullable().optional(),
  })
  .strict();
export const activationListSchema = z
  .object({
    proposals: z.array(activationSummarySchema).max(50),
    truncated: z.boolean(),
  })
  .strict();
export const activationViewSchema = activationSummarySchema.extend({
  listingId: z.uuid(),
  otherListingId: z.uuid(),
  hostIsYou: z.boolean(),
  acceptedByYou: z.boolean(),
  acceptedCount: z.number().int().nonnegative(),
  pickup: geoPointSchema,
  drop: geoPointSchema,
  stops: z.array(
    z.object({
      kind: z.enum(["PICKUP", "DROP"]),
      rider: z.enum(["YOU", "OTHER_RIDER"]),
    }),
  ),
  pickupWindow: z.object({
    start: z.iso.datetime(),
    end: z.iso.datetime(),
  }),
  distanceM: z.number().finite().nonnegative(),
  durationS: z.number().finite().nonnegative(),
  addedSeconds: z.number().finite().nonnegative(),
  quoteType: z.literal("UNAVAILABLE"),
  participantCount: z.literal(2),
});
export const activationProposeSchema = z
  .object({
    otherListingId: z.uuid(),
    expectedVersion: z.number().int().positive(),
    otherExpectedVersion: z.number().int().positive(),
  })
  .strict();
export const activationDecisionSchema = z
  .object({ decision: z.enum(["ACCEPT", "DECLINE"]) })
  .strict();
