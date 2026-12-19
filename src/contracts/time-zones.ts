import { z } from "zod";

// Drafts written before timezone selection existed must keep their original meaning.
export const legacyTripTimeZone = "Asia/Kolkata";
export function isNamedTimeZone(value: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+./-]{0,99}$/.test(value)) return false;
  try {
    // Use the browser's IANA database for name validation. Only the departure
    // editor needs Temporal's handling of ambiguous or nonexistent local times.
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
export const timeZoneSchema = z
  .string()
  .max(100)
  .refine(isNamedTimeZone, "Choose a valid IANA timezone");
