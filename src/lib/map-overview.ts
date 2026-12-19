import type { MapConfig } from "../../map-config.mjs"

// Keep the initial camera and asset in sync with scripts/render-city-overview.mjs.
export const cityCentre = { lat: 12.9716, lng: 77.5946 }
export const overviewUrl = "/bengaluru-z11.webp"
export function hasCityOverview(config: MapConfig | null) {
  return config?.kind === "openfreemap" && config.styleUrl === "https://tiles.openfreemap.org/styles/liberty"
}
