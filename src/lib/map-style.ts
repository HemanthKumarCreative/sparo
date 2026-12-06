import type { StyleSpecification } from "maplibre-gl";
import type { MapConfig } from "../../map-config.mjs";
export function mapStyle(config: MapConfig): StyleSpecification | string {
  if (config.kind === "openfreemap") return config.styleUrl;
  return {
    version: 8,
    sources: {
      basemap: {
        type: "raster",
        tiles: [config.tileUrl],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [{ id: "basemap", type: "raster", source: "basemap" }],
  };
}
