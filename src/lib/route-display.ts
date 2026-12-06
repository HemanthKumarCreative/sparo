import type { RoutePreview } from "@costride/shared";

type Position = [number, number];
const near = (longitude: number, anchor: number) =>
  longitude + 360 * Math.round((anchor - longitude) / 360);

// Unwrap only rendering coordinates; API pins and road geometry stay unchanged.
export function routeDisplay(
  route: Pick<RoutePreview["route"], "geometry" | "waypoints">,
) {
  let previous = route.geometry[0]![0];
  const geometry = route.geometry.map(([lng, lat]): Position => {
    previous = near(lng, previous);
    return [previous, lat];
  });
  const waypoints = route.waypoints.map((point, index) => {
    const anchor = (index === 0 ? geometry[0] : geometry.at(-1))![0];
    return {
      requested: [
        near(point.requested.lng, anchor),
        point.requested.lat,
      ] as Position,
      snapped: [near(point.snapped.lng, anchor), point.snapped.lat] as Position,
    };
  });
  return { geometry, waypoints };
}
