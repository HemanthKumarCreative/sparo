import { z } from "zod";
import { geoPointSchema, poolStatusSchema, riderIdSchema } from "./schemas";

export const bookingMemberSchema = z
  .object({
    id: riderIdSchema,
    displayName: z.string(),
  })
  .strict();

export const bookingStopSchema = z
  .object({
    kind: z.enum(["PICKUP", "DROP"]),
    riderId: riderIdSchema,
    point: geoPointSchema,
  })
  .strict();

export const bookingCabSchema = z
  .object({
    plate: z.string(),
    model: z.string(),
    provider: z.string(),
    etaAt: z.string(),
    confirmedBy: riderIdSchema,
    confirmedAt: z.iso.datetime(),
    verification: z.literal("RIDER_REPORTED"),
  })
  .strict();

export const bookingViewSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    status: poolStatusSchema,
    bookerId: riderIdSchema.nullable(),
    claimedAt: z.iso.datetime().nullable(),
    cab: bookingCabSchema.nullable(),
    suggestedBookerId: riderIdSchema.nullable(),
    suggestionReason: z.enum(["FINAL_DROP", "LONGEST_SOLO_ROUTE"]).nullable(),
    members: z.array(bookingMemberSchema),
    orderedStops: z.array(bookingStopSchema),
    stopListText: z.string(),
    transfer: z
      .object({
        id: z.uuid(),
        fromId: riderIdSchema,
        recipientId: riderIdSchema,
        expiresAt: z.iso.datetime(),
      })
      .nullable(),
    canClaim: z.boolean(),
    canManage: z.boolean(),
    canAcceptTransfer: z.boolean(),
  })
  .strict();

export type BookingView = z.infer<typeof bookingViewSchema>;

export const bookingMutationResultSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    status: poolStatusSchema,
    bookerId: riderIdSchema.nullable(),
    transferId: z.uuid().nullable().optional(),
    transferExpiresAt: z.iso.datetime().nullable().optional(),
  })
  .strict();