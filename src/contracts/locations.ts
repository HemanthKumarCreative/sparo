import { z } from "zod";
import { pointSchema } from "./schemas";
import { tripSettingsSchema } from "./journeys";

export const placeSearchSchema = z
  .object({
    query: z.string().trim().min(2).max(200),
    bias: pointSchema.optional(),
  })
  .strict();
export const placeDetailsSchema = z
  .object({ placeId: z.string().min(1).max(4096) })
  .strict();
export const placeReverseSchema = z.object({ point: pointSchema }).strict();
const place = z
  .object({
    placeId: z.string().min(1).max(4096),
    label: z.string().min(1).max(2048),
  })
  .strict();
const common = {
  provider: z.enum(["ola", "photon"]),
  cachePolicy: z.literal("NO_STORE"),
  requiresPinConfirmation: z.literal(true),
};
export const placeSearchResultSchema = z
  .object({
    ...common,
    results: z.array(place.extend({ point: pointSchema.optional() })).max(10),
    attributionHtml: z.array(z.string().max(8192)).max(20).optional(),
  })
  .strict();
export const placeDetailsResultSchema = z
  .object({
    ...common,
    ...place.shape,
    point: pointSchema,
    inServiceArea: z.boolean(),
    attributionHtml: z.array(z.string().max(8192)).max(20),
  })
  .strict();
export const placeReverseResultSchema = z
  .object({
    ...common,
    point: pointSchema,
    inServiceArea: z.boolean(),
    results: z.array(place).max(10),
    attributionHtml: z.array(z.string().max(8192)).max(20),
  })
  .strict();
export const locationCheckSchema = z
  .object({ point: pointSchema, inServiceArea: z.boolean() })
  .strict();
export type PlaceSearchResult = z.infer<typeof placeSearchResultSchema>;
export type PlaceDetailsResult = z.infer<typeof placeDetailsResultSchema>;
export type PlaceReverseResult = z.infer<typeof placeReverseResultSchema>;

// Only rider input is durable. Provider result text, IDs and attributions stay in memory.
const text = z
  .string()
  .max(200)
  .refine(
    (s) =>
      !Array.from(s).some(
        (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
      ),
    "Use one line of text",
  );
export const locationDraftSchema = z
  .object({
    query: text,
    latitude: z.string().max(24),
    longitude: z.string().max(24),
    point: pointSchema.nullable(),
    source: z
      .enum(["BROWSER", "SEARCH", "MAP", "MANUAL"])
      .nullable(),
    accuracyM: z.number().nonnegative().max(20_000_000).nullable(),
    observedAt: z.iso.datetime().nullable(),
    landmark: text,
    confirmedAt: z.iso.datetime().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.point && (!value.source || !value.observedAt))
      ctx.addIssue({
        code: "custom",
        message: "Position needs a source and observation time",
      });
    if (
      !value.point &&
      (value.source ||
        value.observedAt ||
        value.confirmedAt ||
        value.accuracyM !== null)
    )
      ctx.addIssue({ code: "custom", message: "Choose a position first" });
    if (
      value.accuracyM !== null &&
      value.source !== "BROWSER"
    )
      ctx.addIssue({
        code: "custom",
        message: "Only device observations have accuracy",
      });
    if (
      value.confirmedAt &&
      (Number(value.latitude) !== value.point?.lat ||
        Number(value.longitude) !== value.point?.lng)
    )
      ctx.addIssue({
        code: "custom",
        message: "Confirm the edited coordinates",
      });
  });
export const tripDraftDataSchema = z
  .object({
    pickup: locationDraftSchema,
    drop: locationDraftSchema,
    settings: tripSettingsSchema.optional(),
  })
  .strict();
export const tripDraftSchema = z
  .object({
    version: z.uuid(),
    data: tripDraftDataSchema,
    expiresAt: z.iso.datetime(),
  })
  .strict();
export const tripDraftEnvelopeSchema = z
  .object({ draft: tripDraftSchema.nullable() })
  .strict();
export const tripDraftWriteSchema = z
  .object({
    expectedVersion: z.uuid().nullable(),
    mutationId: z.uuid(),
    data: tripDraftDataSchema,
  })
  .strict();
export type LocationDraft = z.infer<typeof locationDraftSchema>;
export type TripDraftData = z.infer<typeof tripDraftDataSchema>;
export type TripDraft = z.infer<typeof tripDraftSchema>;
export type TripDraftWrite = z.infer<typeof tripDraftWriteSchema>;
export function emptyLocation(): LocationDraft {
  return {
    query: "",
    latitude: "",
    longitude: "",
    point: null,
    source: null,
    accuracyM: null,
    observedAt: null,
    landmark: "",
    confirmedAt: null,
  };
}
export function emptyTripDraft(): TripDraftData {
  return { pickup: emptyLocation(), drop: emptyLocation() };
}
