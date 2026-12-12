/** Matches product shell: task-first below 800px (see DESIGN.md / UX-CONTRACT). */
export const APP_VIEWPORT_QUERY = "(max-width: 799px)"

/** Phones/tablets that primarily use touch (covers wide tablets in landscape). */
export const TOUCH_PRIMARY_QUERY = "(hover: none) and (pointer: coarse)"

export const STANDALONE_QUERY = "(display-mode: standalone)"

/** Desktop phone-frame kicks in at this width (matches DeviceGate). */
export const DESKTOP_FRAME_QUERY = "(min-width: 800px)"

export const isStandaloneDisplay = () => {
  if (typeof window === "undefined") return false
  const media = window.matchMedia(STANDALONE_QUERY).matches
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone,
  )
  return media || iosStandalone
}

/**
 * Whether this device may run the rider app (OTP, trips, live rides).
 * All browsers get the app; desktop uses a phone-width frame via DeviceGate.
 */
export const canUseRiderApp = () => typeof window !== "undefined"
