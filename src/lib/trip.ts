import {
  departureInstant,
  emptyTripSettings,
  tripTimeZone,
  type TripDraftData,
  type TripRequestData,
} from "@costride/shared";
export function tripFromDraft(data: TripDraftData): TripRequestData {
  const settings = data.settings ?? emptyTripSettings(),
    zone = tripTimeZone(settings),
    start = departureInstant(
      settings.departureStart,
      zone,
      settings.departureStartOccurrence,
    ),
    end = departureInstant(
      settings.departureEnd,
      zone,
      settings.departureEndOccurrence,
    );
  if (
    !data.pickup.point ||
    !data.pickup.confirmedAt ||
    !data.drop.point ||
    !data.drop.confirmedAt ||
    !start ||
    !end
  )
    throw new Error("Confirm both pins and a departure window first");
  return {
    pickup: {
      ...data.pickup.point,
      label: data.pickup.landmark.trim() || "Confirmed pickup",
    },
    drop: {
      ...data.drop.point,
      label: data.drop.landmark.trim() || "Confirmed destination",
    },
    departureWindow: { start, end },
    seatsNeeded: settings.seatsNeeded,
    luggageUnits: Number(settings.luggageUnits),
    womenOnly: settings.womenOnly,
    menOnly: !!settings.menOnly,
    verifiedOnly: settings.verifiedOnly,
  };
}
