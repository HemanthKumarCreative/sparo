import { z } from "zod"
import { publicAreaSchema } from "./matches"
import { riderIdSchema } from "./schemas"

export const reportCategorySchema = z.enum([
  "HARASSMENT",
  "SAFETY",
  "PAYMENT",
  "NO_SHOW",
  "OTHER",
])
export const reportCreateSchema = z
  .object({
    poolId: z.uuid(),
    subjectId: riderIdSchema,
    category: reportCategorySchema,
    note: z.string().trim().min(1).max(500).optional(),
    preserveEvidence: z.boolean().default(false),
  })
  .strict()
export const reportResultSchema = z
  .object({
    reportId: z.uuid(),
    status: z.literal("OPEN"),
    evidenceRef: z.string().nullable(),
  })
  .strict()
export const feedbackRatingSchema = z.enum(["SMOOTH", "LATE", "REPORT", "BLOCK"])
export const feedbackCreateSchema = z
  .object({
    subjectId: riderIdSchema,
    rating: feedbackRatingSchema,
    note: z.string().trim().min(1).max(300).optional(),
  })
  .strict()
export const feedbackResultSchema = z
  .object({
    feedbackId: z.uuid(),
    rating: feedbackRatingSchema,
    blockSuggested: z.boolean(),
  })
  .strict()
export const familyLinkScopeSchema = z.enum(["PROGRESS", "STATUS_ONLY"])
export const familyLinkCreateSchema = z
  .object({
    scope: familyLinkScopeSchema.default("PROGRESS"),
  })
  .strict()
export const familyLinkResultSchema = z
  .object({
    linkId: z.uuid(),
    token: z.string().min(16).max(128),
    expiresAt: z.iso.datetime(),
    scope: familyLinkScopeSchema,
  })
  .strict()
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
  .strict()
export const trustSummarySchema = z
  .object({
    completedTrips: z.number().int().nonnegative(),
    trustScore: z.number().int(),
    label: z.enum(["NEW_RIDER", "ESTABLISHED"]),
    historyStatus: z.enum(["AVAILABLE", "UNAVAILABLE"]),
  })
  .strict()
export type TrustSummary = z.infer<typeof trustSummarySchema>
export const deletionRequestSchema = z
  .object({
    rationale: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
export const deletionRequestResultSchema = z
  .object({
    requestId: z.uuid(),
    status: z.literal("PENDING"),
  })
  .strict()
export const blocksListSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string(),
        display_name: z.string(),
        created_at: z.coerce.date(),
      }),
    ),
    nextCursor: z.string().nullable(),
  })
  .strict()
export const blockMutationResultSchema = z
  .object({
    subjectId: z.uuid(),
    blocked: z.boolean(),
    currentPoolRequiresReview: z.boolean().optional(),
  })
  .strict()
