import { z } from "zod";
import { geoPointSchema, poolStatusSchema, riderIdSchema } from "./schemas";

export const travelStopSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(["PICKUP", "DROP"]),
    riderId: riderIdSchema,
    point: geoPointSchema,
    completed: z.boolean(),
    completedAt: z.iso.datetime().nullable(),
  })
  .strict();

export const travelMemberSchema = z
  .object({
    id: riderIdSchema,
    displayName: z.string(),
    arrivedAt: z.iso.datetime().nullable(),
    boardedAt: z.iso.datetime().nullable(),
    droppedAt: z.iso.datetime().nullable(),
    memberStatus: z.enum(["ACTIVE", "LEFT", "REMOVED"]),
  })
  .strict();

export const pickupDeadlineSchema = z
  .object({
    riderId: riderIdSchema,
    arrivedAt: z.iso.datetime(),
    deadlineAt: z.iso.datetime(),
    generation: z.number().int().positive(),
    extended: z.boolean(),
    noShowDue: z.boolean(),
    secondsRemaining: z.number().int().nonnegative(),
  })
  .strict()
  .nullable();

export const travelViewSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    status: poolStatusSchema,
    routeVersion: z.number().int().positive(),
    stops: z.array(travelStopSchema).min(2).max(6),
    members: z.array(travelMemberSchema).min(1).max(3),
    pickupDeadline: pickupDeadlineSchema,
    interruptReason: z.string().nullable(),
    canArrive: z.boolean(),
    canExtendDeadline: z.boolean(),
    canReportNoShow: z.boolean(),
    canBoard: z.boolean(),
    canStartTransit: z.boolean(),
    canMarkDrop: z.boolean(),
    canComplete: z.boolean(),
    canInterrupt: z.boolean(),
  })
  .strict();

export type TravelView = z.infer<typeof travelViewSchema>;

const version = z.number().int().positive();

export const travelActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("ARRIVE"),
      expectedVersion: version,
      arrivedConfirmed: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.literal("EXTEND_DEADLINE"),
      expectedVersion: version,
      deadlineGeneration: version,
      extendConfirmed: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.literal("NO_SHOW_REMOVE"),
      expectedVersion: version,
      subjectId: riderIdSchema,
      deadlineGeneration: version,
      removalConfirmed: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("BOARD"), expectedVersion: version }).strict(),
  z
    .object({
      action: z.literal("START_TRANSIT"),
      expectedVersion: version,
      startConfirmed: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("MARK_DROP"), expectedVersion: version }).strict(),
  z
    .object({
      action: z.literal("COMPLETE"),
      expectedVersion: version,
      completeConfirmed: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.literal("INTERRUPT"),
      expectedVersion: version,
      reason: z.string().trim().min(1).max(300),
      interruptConfirmed: z.literal(true),
    })
    .strict(),
]);

export type TravelAction = z.infer<typeof travelActionSchema>;

const travelActionKind = z.enum([
  "ARRIVE",
  "EXTEND_DEADLINE",
  "NO_SHOW_REMOVE",
  "BOARD",
  "START_TRANSIT",
  "MARK_DROP",
  "COMPLETE",
  "INTERRUPT",
]);

export const travelMutationResultSchema = z
  .object({
    poolId: z.uuid(),
    version: z.number().int().positive(),
    status: poolStatusSchema,
    action: travelActionKind,
    pickupDeadline: pickupDeadlineSchema,
  })
  .strict();

export type TravelMutationResult = z.infer<typeof travelMutationResultSchema>;