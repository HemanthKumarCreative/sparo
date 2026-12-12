import { poolStatusSchema, type PoolStatus } from "./schemas";
const transitions: Record<PoolStatus, readonly PoolStatus[]> = {
  // Solo host may claim booking directly from OPEN (no co-rider lock step).
  OPEN: ["LOCKED", "BOOKING_IN_PROGRESS", "EXPIRED", "CANCELLED"],
  LOCKED: ["OPEN", "BOOKING_IN_PROGRESS", "CANCELLED"],
  BOOKING_IN_PROGRESS: ["LOCKED", "CAB_CONFIRMED", "CANCELLED"],
  // Returning to LOCKED requires explicit external-cancellation reconciliation in Booking.
  CAB_CONFIRMED: ["LOCKED", "IN_TRANSIT", "CANCELLED"],
  IN_TRANSIT: ["COMPLETED"],
  COMPLETED: ["SETTLED"],
  SETTLED: [],
  CANCELLED: [],
  EXPIRED: [],
};
/** Structural check only; command handlers must enforce role, consent and external-booking guards. */
export function assertTransition(from: PoolStatus, to: PoolStatus): void {
  poolStatusSchema.parse(from);
  poolStatusSchema.parse(to);
  if (!transitions[from].includes(to))
    throw new Error(`Illegal transition ${from} -> ${to}`);
}
export function isDiscoverable(
  status: PoolStatus,
  deadline: string,
  now: number,
): boolean {
  const expires = Date.parse(deadline);
  return (
    (status === "OPEN" || status === "LOCKED") &&
    Number.isFinite(expires) &&
    expires > now
  );
}
