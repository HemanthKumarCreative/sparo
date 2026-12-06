import { z } from "zod"
import { moneySchema, poolStatusSchema, riderIdSchema } from "./schemas"
import { vpaSchema, upiPayParamsSchema } from "./upi"

export const quoteTypeSchema = z.enum(["ESTIMATE", "FINAL"])
export const fareRevisionStatusSchema = z.enum([
  "PENDING",
  "ACKNOWLEDGED",
  "DISPUTED",
  "SUPERSEDED",
])
export const obligationKindSchema = z.enum(["REIMBURSEMENT", "REFUND"])
export const obligationStatusSchema = z.enum([
  "OPEN",
  "SENT",
  "CONFIRMED",
  "DISPUTED",
  "CANCELLED",
])
export const paymentEventKindSchema = z.enum([
  "SENT",
  "CONFIRMED",
  "DISPUTED",
  "NOTE",
])
export const fareDecisionSchema = z.enum(["ACKNOWLEDGED", "DISPUTED"])

const version = z.number().int().positive()

export const fareChargeInputSchema = z
  .object({
    kind: z.string().trim().min(1).max(40),
    amountPaise: moneySchema.refine((v) => v > 0, "Charge amount must be positive"),
    includedInTotal: z.boolean(),
    eligibleParticipants: z
      .array(
        z
          .object({
            id: riderIdSchema,
            passengers: z.union([z.literal(1), z.literal(2)]),
          })
          .strict(),
      )
      .min(1)
      .max(6),
    reason: z.string().trim().min(1).max(300).optional(),
  })
  .strict()

export const fareRevisionCreateSchema = z
  .object({
    expectedVersion: version,
    routeVersion: version,
    quoteType: quoteTypeSchema,
    totalFarePaise: moneySchema.refine((v) => v > 0, "Enter the agreed cab fare"),
    charges: z.array(fareChargeInputSchema).max(50).default([]),
    receiptId: z.uuid().optional(),
  })
  .strict()

export const fareRevisionActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("ACKNOWLEDGE"),
      revisionId: z.uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("DISPUTE"),
      revisionId: z.uuid(),
      note: z.string().trim().min(1).max(300),
    })
    .strict(),
])

export const fareChargeViewSchema = z
  .object({
    id: z.uuid(),
    kind: z.string(),
    amountPaise: moneySchema,
    includedInTotal: z.boolean(),
    eligibleParticipants: z.array(
      z.object({ id: riderIdSchema, passengers: z.union([z.literal(1), z.literal(2)]) }),
    ),
    reason: z.string().nullable(),
  })
  .strict()

export const fareAllocationViewSchema = z
  .object({
    riderId: riderIdSchema,
    displayName: z.string(),
    baseSharePaise: moneySchema,
    fixedSharePaise: moneySchema,
    totalSharePaise: moneySchema,
    decision: fareDecisionSchema.nullable(),
  })
  .strict()

export const fareRevisionViewSchema = z
  .object({
    id: z.uuid(),
    revision: z.number().int().positive(),
    routeVersion: z.number().int().positive(),
    submittedBy: riderIdSchema,
    quoteType: quoteTypeSchema,
    status: fareRevisionStatusSchema,
    totalFarePaise: moneySchema,
    currency: z.literal("INR"),
    receiptId: z.uuid().nullable(),
    createdAt: z.iso.datetime(),
    charges: z.array(fareChargeViewSchema),
    allocations: z.array(fareAllocationViewSchema),
    materialIncrease: z.boolean(),
    priorTotalPaise: moneySchema.nullable(),
  })
  .strict()

export const fareLedgerViewSchema = z
  .object({
    poolId: z.uuid(),
    version: version,
    status: poolStatusSchema,
    bookerId: riderIdSchema.nullable(),
    currency: z.literal("INR"),
    paymentMethod: z.literal("UPI"),
    revisions: z.array(fareRevisionViewSchema),
    canSubmitRevision: z.boolean(),
    canAcknowledge: z.boolean(),
    canDispute: z.boolean(),
    canCreateObligations: z.boolean(),
  })
  .strict()

export const fareRevisionResultSchema = z
  .object({
    poolId: z.uuid(),
    version: version,
    revision: fareRevisionViewSchema,
  })
  .strict()

export const receiptContentTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "application/pdf",
])

export const receiptUploadSchema = z
  .object({
    contentBase64: z.string().min(1).max(8_388_608),
    contentType: receiptContentTypeSchema,
  })
  .strict()

export const receiptViewSchema = z
  .object({
    id: z.uuid(),
    poolId: z.uuid(),
    uploadedBy: riderIdSchema,
    contentType: receiptContentTypeSchema,
    byteSize: z.number().int().positive(),
    createdAt: z.iso.datetime(),
  })
  .strict()

export const paymentActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("CREATE_OBLIGATIONS"),
      revisionId: z.uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("MARK_SENT"),
      obligationId: z.uuid(),
      note: z.string().trim().min(1).max(300).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("CONFIRM"),
      obligationId: z.uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("DISPUTE"),
      obligationId: z.uuid(),
      note: z.string().trim().min(1).max(300),
    })
    .strict(),
])

export const paymentEventViewSchema = z
  .object({
    id: z.uuid(),
    actorId: riderIdSchema,
    kind: paymentEventKindSchema,
    note: z.string().nullable(),
    createdAt: z.iso.datetime(),
  })
  .strict()

export const paymentObligationViewSchema = z
  .object({
    id: z.uuid(),
    revisionId: z.uuid(),
    payerId: riderIdSchema,
    payeeId: riderIdSchema,
    payerName: z.string(),
    payeeName: z.string(),
    amountPaise: moneySchema,
    kind: obligationKindSchema,
    status: obligationStatusSchema,
    events: z.array(paymentEventViewSchema),
    canMarkSent: z.boolean(),
    canConfirm: z.boolean(),
    canDispute: z.boolean(),
    payeeVpa: vpaSchema.nullable(),
  })
  .strict()

export const settlementViewSchema = z
  .object({
    poolId: z.uuid(),
    version: version,
    status: poolStatusSchema,
    currency: z.literal("INR"),
    paymentMethod: z.literal("UPI"),
    obligations: z.array(paymentObligationViewSchema),
    allConfirmed: z.boolean(),
  })
  .strict()

export const paymentMutationResultSchema = z
  .object({
    poolId: z.uuid(),
    version: version,
    status: poolStatusSchema,
    obligation: paymentObligationViewSchema.optional(),
    obligations: z.array(paymentObligationViewSchema).optional(),
  })
  .strict()

export const upiPayloadViewSchema = upiPayParamsSchema
  .extend({
    uri: z.string().min(1),
    amountPaise: moneySchema,
    obligationId: z.uuid(),
    poolId: z.uuid(),
  })
  .strict()

export type FareLedgerView = z.infer<typeof fareLedgerViewSchema>
export type SettlementView = z.infer<typeof settlementViewSchema>
export type UpiPayloadView = z.infer<typeof upiPayloadViewSchema>