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
  const comma = cleaned.indexOf(",")
  if (comma > 0) {
    return {
      primary: cleaned.slice(0, comma).trim(),
      secondary: cleaned.slice(comma + 1).trim(),
    }
  }

  return { primary: cleaned, secondary: "" }
}
