import process from "node:process";
import { URL } from "node:url";
function resourceOrigin(value) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname.includes("*") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error(
      "Map resource origins must be HTTPS origins without paths or credentials",
    );
  return url.origin;
}
export function mapConfig(env = process.env) {
  const tileUrl = env.COSTRIDE_PUBLIC_MAP_TILE_URL?.trim();
  const provider =
    env.COSTRIDE_PUBLIC_MAP_PROVIDER?.trim() ||
    (tileUrl ? "raster" : "openfreemap");
  if (provider === "disabled") return null;
  if (provider === "openfreemap") {
    const styleUrl =
      env.COSTRIDE_PUBLIC_MAP_STYLE_URL?.trim() ||
      "https://tiles.openfreemap.org/styles/liberty";
    const local =
      styleUrl.startsWith("/") &&
      !styleUrl.startsWith("//") &&
      !styleUrl.includes("\\");
    const url = new URL(styleUrl, "https://self.invalid");
    if (
      (!local && !styleUrl.startsWith("https://")) ||
      styleUrl.includes("\\") ||
      url.username ||
      url.password ||
      url.hash
    )
      throw new Error(
        "Map style must use HTTPS or a same-origin path without credentials",
      );
    const origins = [
      "https://tiles.openfreemap.org",
      ...(local ? [] : [url.origin]),
      ...(env.COSTRIDE_PUBLIC_MAP_RESOURCE_ORIGINS?.trim()
        .split(/\s+/)
        .filter(Boolean) ?? []),
    ];
    return {
      kind: "openfreemap",
      styleUrl,
      resourceOrigins: [...new Set(origins.map(resourceOrigin))],
      credits: [
        { label: "OpenFreeMap", url: "https://openfreemap.org/" },
        { label: "© OpenMapTiles", url: "https://www.openmaptiles.org/" },
        {
          label: "© OpenStreetMap contributors",
          url: "https://www.openstreetmap.org/copyright",
        },
      ],
    };
  }
  if (provider !== "raster" || !tileUrl)
    throw new Error(
      "Choose openfreemap, raster with a tile URL, or disabled for the map provider",
    );
  const attribution = env.COSTRIDE_PUBLIC_MAP_ATTRIBUTION?.trim();
  const attributionUrl = env.COSTRIDE_PUBLIC_MAP_ATTRIBUTION_URL?.trim();
  const local =
      tileUrl.startsWith("/") &&
      !tileUrl.startsWith("//") &&
      !tileUrl.includes("\\"),
    url = new URL(tileUrl, "https://self.invalid"),
    credit = new URL(attributionUrl ?? "invalid");
  if (
    (!local && !tileUrl.startsWith("https://")) ||
    tileUrl.includes("\\") ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    !["{z}", "{x}", "{y}"].every((value) => tileUrl.includes(value)) ||
    !attribution ||
    attribution.length > 500 ||
    credit.protocol !== "https:" ||
    credit.username ||
    credit.password
  )
    throw new Error(
      "Configure an HTTPS raster tile template and plain-text attribution with an HTTPS credit link",
    );
  return {
    kind: "raster",
    tileUrl,
    resourceOrigins: local ? [] : [url.origin],
    credits: [{ label: attribution, url: credit.href }],
  };
}
