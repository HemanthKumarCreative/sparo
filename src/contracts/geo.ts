import { gridDisk, latLngToCell } from "h3-js";
import { pointSchema, type Point } from "./schemas";
const rad = (n: number) => (n * Math.PI) / 180;
export function toLngLat(point: Point): [number, number] {
  const p = pointSchema.parse(point);
  return [p.lng, p.lat];
}
export function haversineM(a: Point, b: Point): number {
  pointSchema.parse(a);
  pointSchema.parse(b);
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function bearing(a: Point, b: Point): number {
  pointSchema.parse(a);
  pointSchema.parse(b);
  if (haversineM(a, b) < 0.001)
    throw new Error("Bearing requires distinct points");
  const d = rad(b.lng - a.lng);
  return (
    ((Math.atan2(
      Math.sin(d) * Math.cos(rad(b.lat)),
      Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
        Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(d),
    ) *
      180) /
      Math.PI +
      360) %
    360
  );
}
export function headingDifference(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b))
    throw new Error("Invalid heading");
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}
/** Coordinate validity is independent of operational restrictions and road access. */
export function isValidCoordinate(p: Point): boolean {
  return pointSchema.safeParse(p).success;
}

/** Dense sampling + one-ring buffer is candidate retrieval, never proof of route feasibility. */
export function routeCoverage(points: readonly Point[], resolution: 7 | 8 = 7) {
  if (resolution !== 7 && resolution !== 8)
    throw new Error("Unsupported H3 resolution");
  if (points.length < 2 || points.length > 20000)
    throw new Error("Invalid geometry length");
  const ordered: { cell: string; distanceM: number }[] = [];
  const cells = new Set<string>();
  let distanceM = 0;
  for (const p of points) pointSchema.parse(p);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!,
      b = points[i]!,
      length = haversineM(a, b),
      steps = Math.max(1, Math.ceil(length / 75)),
      longitudeDelta = ((b.lng - a.lng + 540) % 360) - 180;
    if (distanceM + length > 500000 || ordered.length + steps > 30000)
      throw new Error("Geometry budget exceeded");
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps,
        cell = latLngToCell(
          a.lat + (b.lat - a.lat) * t,
          ((a.lng + longitudeDelta * t + 540) % 360) - 180,
          resolution,
        );
      ordered.push({ cell, distanceM: distanceM + length * t });
      for (const nearby of gridDisk(cell, 1)) cells.add(nearby);
    }
    distanceM += length;
  }
  return { ordered, cells: [...cells], distanceM };
}
