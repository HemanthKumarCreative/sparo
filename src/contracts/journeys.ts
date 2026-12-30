import { z } from "zod";
import { defaultPolicy } from "./config";
import { roadPointSchema, tripRequestSchema } from "./schemas";
import { timeZoneSchema, legacyTripTimeZone } from "./time-zones";

export const tripSettingsSchema = z
  .object({
    kind: z.enum(["LIVE", "SCHEDULED"]).optional(),
    flightNumber: z.string().max(16).optional(),
    departureStart: z.string().max(16),
    departureEnd: z.string().max(16),
    timeZone: timeZoneSchema.optional(),
    departureStartOccurrence: z.enum(["earlier", "later"]).optional(),
    departureEndOccurrence: z.enum(["earlier", "later"]).optional(),
    seatsNeeded: z.union([z.literal(1), z.literal(2)]),
    luggageUnits: z.string().regex(/^\d{0,2}$/),
    womenOnly: z.boolean(),
    menOnly: z.boolean().optional(),
    verifiedOnly: z.boolean(),
  })
  .strict();
export type TripSettings = z.infer<typeof tripSettingsSchema>;
export function emptyTripSettings(timeZone?: string): TripSettings {
  return {
    departureStart: "",
    departureEnd: "",
    ...(timeZone ? { timeZone: timeZoneSchema.parse(timeZone) } : {}),
    seatsNeeded: 1,
    luggageUnits: "1",
    womenOnly: false,
    menOnly: false,
    verifiedOnly: false,
  };
}
export function tripTimeZone(settings: TripSettings): string {
  return settings.timeZone ?? legacyTripTimeZone;
}
const liveLeadMs = defaultPolicy.liveLeadSeconds * 1000

/** When an unmatched live listing created at `now` stops accepting requests. */
export function liveDiscoveryExpiry(window: { start: string }, now = Date.now()) {
  return Math.max(now + defaultPolicy.discoveryLifetimeSeconds * 1000, Date.parse(window.start))
}
const liveGraceMs = 60_000

/** Millisecond instants at which the same live window may change eligibility. */
export function liveDepartureDeadlines(window: { start: string; end: string }) {
  const start = Date.parse(window.start)
  return [start - liveLeadMs, start + liveGraceMs + 1, Date.parse(window.end)]
}

export function liveDepartureValid(
  window: { start: string; end: string },
  now = Date.now(),
) {
  const start = Date.parse(window.start),
    end = Date.parse(window.end);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= now - liveGraceMs &&
    start <= now + liveLeadMs &&
    end > now &&
    end >= start &&
    end - start <= 1800000
  );
}
export const soloRouteSchema = z
  .object({
    distanceM: z.number().int().positive().max(1_000_000),
    durationS: z.number().int().nonnegative().max(86400),
    mapVersion: z.string().min(1).max(200),
    geometry: z
      .array(
        z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
      )
      .min(2)
      .max(20000),
    waypoints: z.tuple([roadPointSchema, roadPointSchema]),
  })
  .strict();
export const routePreviewSchema = z
  .object({
    route: soloRouteSchema,
    checkedAt: z.iso.datetime(),
    trafficModel: z.literal("STATIC_ROAD_ESTIMATE"),
    accessVerified: z.literal(false),
    snapWarningM: z.number().nonnegative(),
  })
  .strict();
export type RoutePreview = z.infer<typeof routePreviewSchema>;
export type TripRequestData = z.infer<typeof tripRequestSchema>;
