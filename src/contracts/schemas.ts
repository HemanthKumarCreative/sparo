import { z } from "zod";

/** E.164 phone number used for sign-in. */
export const phoneE164Schema = z
  .string()
  .regex(/^\+[1-9]\d{6,14}$/, "Use international format, e.g. +919876543210");
/** UUID rider identifier returned by the API for pools and legs. */
export const riderIdSchema = z.uuid();
export const pointSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .strict();
export const geoPointSchema = pointSchema.extend({
  label: z.string().trim().min(1).max(200),
});
export const roadPointSchema = z
  .object({
    requested: pointSchema,
    snapped: pointSchema,
    distanceM: z.number().int().nonnegative().max(1000),
  })
  .strict();
export type RoadPoint = z.infer<typeof roadPointSchema>;
export const moneySchema = z.number().int().min(0).max(10_000_000);
export const departureWindowSchema = z
  .object({ start: z.iso.datetime(), end: z.iso.datetime() })
  .refine(
    (v) => Date.parse(v.end) >= Date.parse(v.start),
    "Departure end must follow start",
  );
export const poolStatusSchema = z.enum([
  "OPEN",
  "LOCKED",
  "BOOKING_IN_PROGRESS",
  "CAB_CONFIRMED",
  "IN_TRANSIT",
  "COMPLETED",
  "SETTLED",
  "CANCELLED",
  "EXPIRED",
]);
export const paymentStatusSchema = z.enum([
  "PENDING",
  "SENT",
  "CONFIRMED",
  "DISPUTED",
]);
export const riderLegSchema = z.object({
  riderId: riderIdSchema,
  pickup: geoPointSchema,
  drop: geoPointSchema,
  seatsNeeded: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  luggageUnits: z.number().int().min(0).max(20),
  soloDistanceM: z.number().int().positive().max(1_000_000),
  soloDurationS: z.number().int().min(0).max(86400),
  baselineMapVersion: z.string().min(1),
  // Historical legs may predate road-point preservation. Never invent a snap.
  baselineRoad: z
    .object({ pickup: roadPointSchema, drop: roadPointSchema })
    .strict()
    .optional(),
  departureWindow: departureWindowSchema,
});
export const routeStopSchema = z.object({
  id: z.string().min(1),
  riderId: riderIdSchema,
  kind: z.enum(["PICKUP", "DROP"]),
  point: geoPointSchema,
});
export const tripRequestSchema = z
  .object({
    pickup: geoPointSchema,
    drop: geoPointSchema,
    departureWindow: departureWindowSchema,
    seatsNeeded: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    luggageUnits: z.number().int().min(0).max(20),
    womenOnly: z.boolean(),
    menOnly: z.boolean().optional(),
    verifiedOnly: z.boolean(),
  })
  .strict();
export type Point = z.infer<typeof pointSchema>;
export type RiderLeg = z.infer<typeof riderLegSchema>;
export type RouteStop = z.infer<typeof routeStopSchema>;
export type PoolStatus = z.infer<typeof poolStatusSchema>;
