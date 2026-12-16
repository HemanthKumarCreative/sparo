/** Matches product shell: task-first below 800px (see DESIGN.md / UX-CONTRACT). */
export const APP_VIEWPORT_QUERY = "(max-width: 799px)"

/** Phones/tablets that primarily use touch (covers wide tablets in landscape). */
export const TOUCH_PRIMARY_QUERY = "(hover: none) and (pointer: coarse)"

export const STANDALONE_QUERY = "(display-mode: standalone)"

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
 * Desktop visits to / usually get marketing; /app and ride links open the workspace.
 * Installed PWA (standalone) always gets the app.
 */
export const canUseRiderApp = () => {
  if (typeof window === "undefined") return false
  if (isStandaloneDisplay()) return true
  const narrow = window.matchMedia(APP_VIEWPORT_QUERY).matches
  const touchPrimary = window.matchMedia(TOUCH_PRIMARY_QUERY).matches
  return narrow || touchPrimary
}
