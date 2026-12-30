/** Rider-facing fallback when a pin has no place name yet. Never show coordinates. */
export const selectedStopLabel = (
  kind: "pickup" | "drop",
  source?: "BROWSER" | "SEARCH" | "MAP" | "MANUAL" | null,
) =>
  source === "BROWSER"
    ? "Current location"
    : kind === "pickup"
      ? "Selected pickup"
      : "Selected destination"

const isHouseNumber = (part: string) =>
  /^(?:(?:no|plot|door|house|flat|sy)\.?\s*)?#?\s*[a-z]?[-/]?\d[\w/-]*$/i.test(part)

/** Provider addresses can fall back to raw coordinates, which riders never see. */
export const readableAddress = (label: string | undefined) => {
  const cleaned = label?.trim() ?? ""
  return /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(cleaned) ? "" : cleaned
}

/** Split a place label into a short name and supporting address line. */
export const placeLines = (label: string) => {
  const cleaned = label.trim()
  if (!cleaned) return { primary: label, secondary: "" }

  // Demo / Photon-style: "Name · Area · City"
  if (cleaned.includes(" · ")) {
    const [primary, ...rest] = cleaned.split(" · ")
    return {
      primary: primary?.trim() || cleaned,
      secondary: rest.join(" · ").trim(),
    }
  }

  // Maps / Ola-style: "Name, Area, City, State…"
  const parts = cleaned.split(",").map((part) => part.trim()).filter(Boolean)
  if (parts.length > 1) {
    // A bare house number ("23, 3rd Cross Rd") reads better with its street.
    let count = 1
    while (count < parts.length - 1 && isHouseNumber(parts[count - 1]!)) count++
    return {
      primary: parts.slice(0, count).join(", "),
      secondary: parts.slice(count).join(", "),
    }
  }

  return { primary: cleaned, secondary: "" }
}
