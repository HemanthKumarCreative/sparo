import { z } from "zod";
import { defaultPolicy } from "./config";
import { roadPointSchema, tripRequestSchema } from "./schemas";
import {
  timeZoneSchema,
  legacyTripTimeZone,
  departureInstant,
  resolveDeparture,
} from "./time";

export const tripSettingsSchema = z
  .object({
    kind: z.enum(["LIVE", "SCHEDULED"]).optional(),
    flightNumber: z.string().max(16).optional(),
    departureStart: z.string().max(16),
    departureEnd: z.string().max(16),
    timeZone: timeZoneSchema.optional(),
    departureStartOccurrence: z.enum(["earlier", "later"]).optional(),
    departureEndOccurrence: z.enum(["earlier", "later"]).optional(),
    seatsNeeded: z.union([z.literal(1), z.literal(2), z.literal(3)]),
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
export function liveDepartureValid(
  window: { start: string; end: string },
  now = Date.now(),
) {
  const start = Date.parse(window.start),
    end = Date.parse(window.end);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= now - 60000 &&
    start <= now + 1800000 &&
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
export function tripSettingsErrors(settings: TripSettings, now = Date.now()) {
  const errors: Partial<Record<keyof TripSettings, string>> = {};
  const zone = tripTimeZone(settings);
  if (!timeZoneSchema.safeParse(zone).success)
    errors.timeZone = "Choose a valid pickup timezone.";
  const start = departureInstant(
      settings.departureStart,
      zone,
      settings.departureStartOccurrence,
    ),
    end = departureInstant(
      settings.departureEnd,
      zone,
      settings.departureEndOccurrence,
    );
  const dateError = (value: string, title: string) => {
    const result = resolveDeparture(value, zone);
    if (result.kind === "NONEXISTENT")
      return `This time does not occur in ${zone} because clocks change. Choose another time.`;
    if (result.kind === "VALID" && result.choices.length === 2)
      return "This time occurs twice. Choose the first or second occurrence.";
    return `Choose ${title} pickup date and time in ${zone}.`;
  };
  if (!start)
    errors.departureStart = dateError(settings.departureStart, "an earliest");
  else if (
    settings.kind === "SCHEDULED" &&
    (Date.parse(start) < now + defaultPolicy.scheduledMinSeconds * 1000 ||
      Date.parse(start) > now + defaultPolicy.scheduledMaxSeconds * 1000)
  )
    errors.departureStart =
      "Choose a scheduled pickup between 30 minutes and 12 hours from now.";
  else if (
    settings.kind !== "SCHEDULED" &&
    (Date.parse(start) < now - 60000 || Date.parse(start) > now + 1800000)
  )
    errors.departureStart =
      "Choose a pickup within the next 30 minutes, or refresh the departure window.";
  if (!end) errors.departureEnd = dateError(settings.departureEnd, "a latest");
  else if (Date.parse(end) <= now)
    errors.departureEnd = "This pickup window has passed. Choose a new time.";
  else if (
    start &&
    (Date.parse(end) < Date.parse(start) ||
      Date.parse(end) - Date.parse(start) > 1800000)
  )
    errors.departureEnd =
      "Latest pickup must follow earliest pickup, within a 30-minute window.";
  if (
    settings.luggageUnits === "" ||
    Number(settings.luggageUnits) > defaultPolicy.maxLuggageUnits
  )
    errors.luggageUnits = `Enter 0 to ${defaultPolicy.maxLuggageUnits} luggage units.`;
  if (
    settings.kind === "SCHEDULED" &&
    !/^[A-Za-z0-9 -]{0,16}$/.test(settings.flightNumber ?? "")
  )
    errors.flightNumber = "Use up to 16 letters, digits, spaces or hyphens.";
  return errors;
}
