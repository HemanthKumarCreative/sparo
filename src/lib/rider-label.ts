type Participants = readonly { riderId: string }[]

// Keep the ride's original numbering even when the current rider is omitted.
export function riderLabel(riderId: string, selfId: string | undefined, riders: Participants, fallbackName?: string) {
  if (riderId === selfId) return "You"
  const index = riders.findIndex(rider => rider.riderId === riderId)
  return index >= 0 ? `Co-rider ${index + 1}` : fallbackName?.trim() || "Rider"
}

export function otherRiders(riders: Participants, selfId: string | undefined) {
  return riders.filter(({ riderId }) => riderId !== selfId)
    .map(({ riderId }) => ({ riderId, label: riderLabel(riderId, selfId, riders) }))
}
