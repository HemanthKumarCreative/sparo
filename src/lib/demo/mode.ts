/** Client-safe demo flag. Set `NEXT_PUBLIC_DEMO_MODE=true` in `.env.local`. */
export const isDemoMode = () =>
  process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
  process.env.NEXT_PUBLIC_DEMO_MODE === "1"

/** Fixed OTP accepted in demo mode (any other 4–8 digit code also works). */
export const DEMO_OTP_CODE = "000000"

/** Must match RiderApiClient verifyOtp: /^[\w-]{43}$/ */
export const DEMO_TOKEN = "demo_otp_token_abcdefghijklmnopqrstuvwxy123"

/**
 * Assumed device GPS in demo mode (Innovative Multiplex, Marathahalli).
 * Used by locate() and the empty locating-map camera.
 */
export const DEMO_CURRENT_LOCATION = {
  placeId: "demo:innovative-multiplex",
  label: "Innovative Multiplex Marathahalli",
  point: { lat: 12.95915, lng: 77.70105 },
} as const
