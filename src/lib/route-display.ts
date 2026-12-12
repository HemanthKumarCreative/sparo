import type { Point, RoutePreview } from "@costride/shared"

type Position = [number, number]

const near = (longitude: number, anchor: number) =>
  longitude + 360 * Math.round((anchor - longitude) / 360)

const samePoint = (a: Position, b: Position) =>
  Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7

/**
 * Road providers snap pins to the driveable network. Keep markers at the
 * requested pins and stitch those coordinates onto the route so the drawn
 * line meets pickup and drop without a gap.
 */
export const stitchRouteToPins = (
  geometry: Position[],
  start?: Position | null,
  end?: Position | null,
): Position[] => {
  if (geometry.length < 2) return geometry
  const next = geometry.map(([lng, lat]) => [lng, lat] as Position)
  if (start && !samePoint(next[0]!, start)) next.unshift(start)
  if (end && !samePoint(next.at(-1)!, end)) next.push(end)
  return next
}

const asLngLat = (point: Point): Position => [point.lng, point.lat]

// Unwrap only rendering coordinates; API pins and road geometry stay unchanged.
export function routeDisplay(
  route: Pick<RoutePreview["route"], "geometry" | "waypoints">,
  pins?: { pickup?: Point | null; drop?: Point | null },
) {
  let previous = route.geometry[0]![0]
  const geometry = route.geometry.map(([lng, lat]): Position => {
    previous = near(lng, previous)
    return [previous, lat]
  })
  const waypoints = route.waypoints.map((point, index) => {
    const anchor = (index === 0 ? geometry[0] : geometry.at(-1))![0]
    return {
      requested: [
        near(point.requested.lng, anchor),
        point.requested.lat,
      ] as Position,
      snapped: [near(point.snapped.lng, anchor), point.snapped.lat] as Position,
    }
  })
  // Prefer the on-map marker coordinates when provided; otherwise use API pins.
  const start = pins?.pickup
    ? asLngLat(pins.pickup)
    : waypoints[0]?.requested
  const end = pins?.drop
    ? asLngLat(pins.drop)
    : waypoints.at(-1)?.requested
  return {
    geometry: stitchRouteToPins(geometry, start, end),
    waypoints,
  }
}
