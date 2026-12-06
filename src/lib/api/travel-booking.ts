import { z } from "zod"
import {
  bookingViewSchema,
  bookingMutationResultSchema,
  travelViewSchema,
  travelActionSchema,
  travelMutationResultSchema,
  type TravelAction,
} from "@costride/shared"
import { SchedulesApi } from "./schedules"

export class TravelBookingApi extends SchedulesApi {
  async poolBooking(id: string, signal: AbortSignal) {
    return bookingViewSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/booking`, { signal }),
    )
  }
  async updateBooking(
    id: string,
    body: unknown,
    key: string,
    signal: AbortSignal,
  ) {
    return bookingMutationResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/booking`, {
        method: "POST",
        body,
        key,
        signal,
      }),
    )
  }
  async confirmCab(
    id: string,
    body: unknown,
    key: string,
    signal: AbortSignal,
  ) {
    return bookingMutationResultSchema
      .extend({ cab: bookingViewSchema.shape.cab })
      .parse(
        await this.request(`pools/${z.uuid().parse(id)}/cab`, {
          method: "POST",
          body,
          key,
          signal,
        }),
      )
  }
  async poolTravel(id: string, signal: AbortSignal) {
    return travelViewSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/travel`, { signal }),
    )
  }
  async updateTravel(
    id: string,
    body: TravelAction,
    key: string,
    signal: AbortSignal,
  ) {
    return travelMutationResultSchema.parse(
      await this.request(`pools/${z.uuid().parse(id)}/travel`, {
        method: "POST",
        body: travelActionSchema.parse(body),
        key,
        signal,
      }),
    )
  }
}