import {
  tripDraftEnvelopeSchema,
  tripDraftWriteSchema,
  type TripDraftWrite,
  routePreviewSchema,
  tripRequestSchema,
  type TripRequestData,
  liveSearchResultSchema,
} from "@costride/shared"
import { ProfileApi } from "./profile"

export class DraftsApi extends ProfileApi {
  async tripDraft(signal: AbortSignal) {
    return tripDraftEnvelopeSchema.parse(
      await this.request("me/trip-draft", { signal }),
    )
  }
  async previewRoute(trip: TripRequestData, signal: AbortSignal) {
    return routePreviewSchema.parse(
      await this.request("routes/preview", {
        method: "POST",
        body: tripRequestSchema.parse(trip),
        signal,
      }),
    )
  }
  async saveTripDraft(input: TripDraftWrite, signal: AbortSignal) {
    return tripDraftEnvelopeSchema.parse(
      await this.request("me/trip-draft", {
        method: "PUT",
        body: tripDraftWriteSchema.parse(input),
        signal,
      }),
    )
  }
  async searchRides(trip: TripRequestData, signal: AbortSignal) {
    return liveSearchResultSchema.parse(
      await this.request("routes/search", {
        method: "POST",
        body: tripRequestSchema.parse(trip),
        signal,
      }),
    )
  }
}