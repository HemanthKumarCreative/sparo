import { z } from "zod";
import { phoneE164Schema } from "./schemas";
import { vpaSchema } from "./upi";
export const genderSchema = z.enum(["WOMAN", "MAN", "OTHER", "UNDISCLOSED"]);
export const displayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a display name")
  .max(128, "Use 128 characters or fewer")
  .refine(
    (value) =>
      !Array.from(value).some(
        (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
      ),
    "Remove line breaks or control characters",
  );
export const profileUpdateSchema = z
  .object({
    expectedVersion: z.number().int().positive(),
    displayName: displayNameSchema.optional(),
    gender: genderSchema.optional(),
    upiVpa: vpaSchema.optional(),
    clearUpiVpa: z.literal(true).optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.displayName !== undefined ||
      v.gender !== undefined ||
      v.upiVpa !== undefined ||
      v.clearUpiVpa === true,
    "Provide a field to update",
  )
  .refine(
    (v) => !(v.upiVpa !== undefined && v.clearUpiVpa === true),
    "Choose either a UPI ID or clearing it",
  );
export const profileSchema = z
  .object({
    id: phoneE164Schema,
    display_name: z.string().min(1).max(128),
    gender: genderSchema,
    contact_shared: z.boolean(),
    profile_version: z.number().int().positive(),
    upi_vpa: vpaSchema.nullable(),
  })
  .strict();
export const myProfileSchema = profileSchema.extend({
  pool_id: z.uuid().nullable(),
});
export type Profile = z.infer<typeof profileSchema>;
export type MyProfile = z.infer<typeof myProfileSchema>;
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
