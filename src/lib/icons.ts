/** Shared Lucide outline stroke for Savari UI — one family, one weight. */
export const ICON_STROKE = 1.75

/** Matches DESIGN.md icons: small 1rem / medium 1.25rem / large 1.5rem */
export const ICON_SIZE = {
  sm: 16,
  md: 20,
  lg: 24,
} as const

/** Canonical Savari icon names — render only via workspace `Icon`. */
export type IconName =
  | "route"
  | "rides"
  | "person"
  | "users"
  | "pin"
  | "calendar"
  | "clock"
  | "chat"
  | "shield"
  | "wallet"
  | "arrow"
  | "arrowLeft"
  | "check"
  | "globe"
  | "search"
  | "close"
  | "plus"
  | "minus"
  | "chevronDown"
  | "chevronUp"
  | "locate"
  | "car"
  | "refresh"
  | "send"
  | "pencil"
  | "copy"
  | "home"
  | "menu"
  | "share"
  | "compass"
  | "luggage"
  | "plane"
  | "info"
  | "warning"
