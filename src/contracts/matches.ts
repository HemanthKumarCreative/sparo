import { z } from "zod";
import { cellToLatLng, getResolution, isValidCell, latLngToCell } from "h3-js";
import { departureWindowSchema, pointSchema, type Point } from "./schemas";

// Public areas describe a grid cell, never a member's address or exact pin.
export const publicAreaSchema = z
  .object({
    cell: z
      .string()
      .refine((cell) => isValidCell(cell) && getResolution(cell) === 6),
    resolution: z.literal(6),
    approximate: z.literal(true),
  })
  .strict();
export function publicArea(point: Point): z.infer<typeof publicAreaSchema> {
  pointSchema.parse(point);
  return {
    cell: latLngToCell(point.lat, point.lng, 6),
    resolution: 6,
    approximate: true,
  };
}
export function publicAreaCenter(
  area: z.infer<typeof publicAreaSchema>,
): Point {
  const [lat, lng] = cellToLatLng(publicAreaSchema.parse(area).cell);
  return { lat, lng };
}
export const matchSummarySchema = z
  .object({
    participantCount: z.number().int().min(1).max(2),
    pickupArea: publicAreaSchema,
    destinationArea: publicAreaSchema,
    departureWindow: departureWindowSchema,
    pickupCompatibility: z.literal("REQUESTED_PIN_ON_CHECKED_ROUTE"),
    estimatedPickupAt: z.iso.datetime(),
    addedSeconds: z.number().finite().nonnegative(),
    fitPercent: z.number().int().min(0).max(100),
    inVehicleDistanceM: z.number().finite().nonnegative(),
    quoteType: z.literal("UNAVAILABLE"),
    requiresMemberConsent: z.boolean(),
    capacity: z
      .object({
        requestedSeats: z.number().int().min(1).max(2),
        requestedLuggageUnits: z.number().int().nonnegative(),
        seatsAvailableOnYourLeg: z.number().int().nonnegative(),
        luggageUnitsAvailableOnYourLeg: z.number().int().nonnegative(),
        seatsRemainingOnYourLeg: z.number().int().nonnegative(),
        luggageUnitsRemainingOnYourLeg: z.number().int().nonnegative(),
        remainingAccountSlots: z.number().int().min(0).max(1),
      })
      .strict()
      .refine(
        (c) =>
          c.seatsAvailableOnYourLeg - c.requestedSeats ===
            c.seatsRemainingOnYourLeg &&
          c.luggageUnitsAvailableOnYourLeg - c.requestedLuggageUnits ===
            c.luggageUnitsRemainingOnYourLeg,
      ),
    preferences: z
      .object({
        womenOnly: z.boolean(),
        verifiedContactOnly: z.boolean(),
      })
      .strict(),
    trust: z
      .object({
        verifiedContactCount: z.number().int().min(0).max(2),
        historyStatus: z.literal("UNAVAILABLE"),
      })
      .strict(),
  })
  .strict();

export const publicMatchCardSchema = matchSummarySchema.extend({
  poolId: z.uuid(),
  version: z.number().int().positive(),
});
export const publicScheduledMatchCardSchema = matchSummarySchema.extend({
  listingId: z.uuid(),
  version: z.number().int().positive(),
});
export type PublicMatchCard = z.infer<typeof publicMatchCardSchema>;
export type PublicScheduledMatchCard = z.infer<
  typeof publicScheduledMatchCardSchema
>;
