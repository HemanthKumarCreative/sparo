import { z } from "zod";
export const policySchema = z
  .object({
    liveLeadSeconds: z.number().int().positive().default(2700),
    liveOverlapSeconds: z.number().int().positive().default(1800),
    scheduledOverlapSeconds: z.number().int().positive().default(1800),
    scheduledMinSeconds: z.number().int().positive().default(1800),
    scheduledMaxSeconds: z.number().int().positive().default(43200),
    discoveryLifetimeSeconds: z.number().int().positive().default(1800),
    maxSeats: z.number().int().min(1).max(3).default(3),
    maxLuggageUnits: z.number().int().min(0).max(20).default(4),
    maxAddedSeconds: z.number().int().min(0).default(600),
    maxDistanceRatio: z.number().min(1).max(2).default(1.25),
    headingDegrees: z.number().min(0).max(180).default(45),
    walkingRadiusM: z.number().int().min(0).default(300),
    gpsAccuracyPromptM: z.number().positive().default(40),
    roadSnapWarningM: z.number().nonnegative().default(20),
    roadSnapMaxM: z.number().positive().max(1000).default(100),
    gpsIntervalSeconds: z.number().positive().default(3),
    searchDebounceMs: z.number().int().positive().default(300),
    noShowSeconds: z.number().int().positive().default(300),
    earlyDropRadiusM: z.number().positive().default(2000),
    lateCancelSeconds: z.number().int().positive().default(120),
    chatBuffer: z.number().int().positive().default(50),
    searchesPerMinute: z.number().int().positive().default(20),
    joinsPerMinute: z.number().int().positive().default(5),
    /** Unused: pending join requests stay open until the ride ends. */
    joinExpirySeconds: z.number().int().positive().default(1800),
    chatMaxChars: z.number().int().positive().default(500),
    noShowWarningSeconds: z.number().int().positive().default(180),
    noShowFinalWarningSeconds: z.number().int().positive().default(60),
    privacyCleanupSeconds: z.number().int().positive().default(1800),
    familyLinkTtlSeconds: z.number().int().positive().default(21600),
    receiptMaxBytes: z.number().int().positive().default(5_242_880),
    currencyCode: z.literal("INR").default("INR"),
    currencyMinorUnit: z.literal(100).default(100),
    paymentMethod: z.literal("UPI").default("UPI"),
    discoveryMaxPools: z.number().int().positive().default(200),
    discoveryMaxMemberships: z.number().int().positive().default(50000),
  })
  .strict()
  .refine(
    (v) => v.scheduledMaxSeconds >= v.scheduledMinSeconds,
    "Invalid schedule horizon",
  )
  .refine(
    (v) => v.roadSnapWarningM < v.roadSnapMaxM,
    "Road snap warning must precede the rejection limit",
  )
  .refine(
    (v) => v.noShowFinalWarningSeconds < v.noShowWarningSeconds,
    "Final no-show warning must precede the mid warning",
  )
  .refine(
    (v) => v.noShowWarningSeconds < v.noShowSeconds,
    "No-show warnings must precede the deadline",
  );
export const defaultPolicy = Object.freeze(policySchema.parse({}));
