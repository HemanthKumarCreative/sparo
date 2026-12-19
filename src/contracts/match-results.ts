// The public area refinements depend on H3. Load these contracts only
// for matching and family links, not when restoring an unrelated trip.
import { z } from "zod";
import { publicAreaSchema, publicMatchCardSchema, publicScheduledMatchCardSchema } from "./matches";
import { soloRouteSchema } from "./journeys";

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

export const familyShareViewSchema = z
  .object({
    stale: z.boolean(),
    reason: z
      .enum(["ACTIVE", "EXPIRED", "REVOKED", "UNAVAILABLE"])
      .optional(),
    status: z
      .enum([
        "OPEN",
        "LOCKED",
        "BOOKING_IN_PROGRESS",
        "CAB_CONFIRMED",
        "IN_TRANSIT",
        "COMPLETED",
        "SETTLED",
        "CANCELLED",
        "EXPIRED",
      ])
      .optional(),
    departureWindow: z
      .object({ start: z.iso.datetime(), end: z.iso.datetime() })
      .optional(),
    participantCount: z.number().int().min(1).max(3).optional(),
    issuerLabel: z.string().optional(),
    pickupArea: publicAreaSchema.optional(),
    dropArea: publicAreaSchema.optional(),
    serverTime: z.iso.datetime(),
  })
  .strict();
