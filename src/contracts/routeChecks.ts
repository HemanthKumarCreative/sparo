import { z } from "zod";
import {
  riderLegSchema,
  routeStopSchema,
  type RiderLeg,
  type RouteStop,
} from "./schemas";
import { defaultPolicy } from "./config";

export interface RouteLegCost {
  distanceM: number;
  durationS: number;
}
/** Validates a complete planned route; live completed-prefix handling belongs in the planner. */
export function checkRoute(
  riders: RiderLeg[],
  stops: RouteStop[],
  legs: RouteLegCost[],
  departureMs: number,
  capacity = {
    seats: defaultPolicy.maxSeats,
    luggage: defaultPolicy.maxLuggageUnits,
  },
) {
  z.array(riderLegSchema).min(1).max(3).parse(riders);
  z.array(routeStopSchema).min(2).max(6).parse(stops);
  z.array(
    z.object({
      distanceM: z.number().finite().nonnegative(),
      durationS: z.number().finite().nonnegative(),
    }),
  ).parse(legs);
  if (
    !Number.isFinite(departureMs) ||
    !Number.isSafeInteger(capacity.seats) ||
    capacity.seats < 1 ||
    !Number.isSafeInteger(capacity.luggage) ||
    capacity.luggage < 0
  )
    throw new Error("Invalid route configuration");
  if (legs.length !== stops.length - 1 || stops.length !== riders.length * 2)
    throw new Error("Incomplete route");
  const members = new Map(riders.map((r) => [r.riderId, r]));
  if (
    members.size !== riders.length ||
    new Set(stops.map((s) => s.id)).size !== stops.length
  )
    throw new Error("Duplicate rider or stop");
  const onboard = new Map<string, { distance: number; seconds: number }>(),
    finished = new Set<string>();
  const metrics: { riderId: string; distanceM: number; durationS: number }[] =
    [];
  let distance = 0,
    seconds = 0,
    seats = 0,
    luggage = 0;
  for (let i = 0; i < stops.length; i++) {
    if (i > 0) {
      distance += legs[i - 1]!.distanceM;
      seconds += legs[i - 1]!.durationS;
    }
    const stop = stops[i]!,
      rider = members.get(stop.riderId);
    if (!rider) throw new Error("Unknown rider");
    const expected = stop.kind === "PICKUP" ? rider.pickup : rider.drop;
    if (stop.point.lat !== expected.lat || stop.point.lng !== expected.lng)
      throw new Error("Stop does not match confirmed pin");
    if (stop.kind === "PICKUP") {
      if (onboard.has(rider.riderId) || finished.has(rider.riderId))
        throw new Error("Repeated pickup");
      const eta = departureMs + seconds * 1000;
      if (
        eta < Date.parse(rider.departureWindow.start) ||
        eta > Date.parse(rider.departureWindow.end)
      )
        throw new Error("Pickup outside accepted window");
      onboard.set(rider.riderId, { distance, seconds });
      seats += rider.seatsNeeded;
      luggage += rider.luggageUnits;
      if (seats > capacity.seats || luggage > capacity.luggage)
        throw new Error("Segment capacity exceeded");
    } else {
      const pickup = onboard.get(rider.riderId);
      if (!pickup) throw new Error("Drop before pickup or repeated drop");
      const distanceM = distance - pickup.distance,
        durationS = seconds - pickup.seconds;
      if (
        distanceM > rider.soloDistanceM * defaultPolicy.maxDistanceRatio ||
        durationS - rider.soloDurationS > defaultPolicy.maxAddedSeconds
      )
        throw new Error("Rider detour exceeded");
      metrics.push({ riderId: rider.riderId, distanceM, durationS });
      onboard.delete(rider.riderId);
      finished.add(rider.riderId);
      seats -= rider.seatsNeeded;
      luggage -= rider.luggageUnits;
    }
  }
  if (onboard.size || finished.size !== riders.length)
    throw new Error("Incomplete passenger journey");
  return metrics;
}
