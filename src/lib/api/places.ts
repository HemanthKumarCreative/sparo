import {
  placeSearchResultSchema,
  placeDetailsResultSchema,
  placeReverseResultSchema,
  locationCheckSchema,
} from "../../contracts/locations"
import { type Point } from "../../contracts/schemas"
import { DraftsApi } from "./drafts"

export class PlacesApi extends DraftsApi {
  async searchPlaces(query: string, signal: AbortSignal, bias?: Point) {
    return placeSearchResultSchema.parse(
      await this.request("places/search", {
        method: "POST",
        body: { query, ...(bias ? { bias } : {}) },
        signal,
      }),
    )
  }
  async placeDetails(placeId: string, signal: AbortSignal) {
    return placeDetailsResultSchema.parse(
      await this.request("places/details", {
        method: "POST",
        body: { placeId },
        signal,
      }),
    )
  }
  async reversePlace(point: Point, signal: AbortSignal) {
    return placeReverseResultSchema.parse(
      await this.request("places/reverse", {
        method: "POST",
        body: { point },
        signal,
      }),
    )
  }
  async checkLocation(point: Point, signal: AbortSignal) {
    return locationCheckSchema.parse(
      await this.request("locations/check", {
        method: "POST",
        body: { point },
        signal,
      }),
    )
  }
}