import { z } from "zod"
import type { TravelAction } from "../../contracts/travel"
import { SchedulesApi } from "./schedules"

export class TravelBookingApi extends SchedulesApi {
  async poolBooking(id: string, signal: AbortSignal) {
    const { bookingViewSchema } = await this.contracts(import("../../contracts/booking"))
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
    const { bookingMutationResultSchema } = await this.contracts(import("../../contracts/booking"))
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
    const { bookingViewSchema, bookingMutationResultSchema } = await this.contracts(import("../../contracts/booking"))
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
    const { travelViewSchema } = await this.contracts(import("../../contracts/travel"))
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
    const { travelActionSchema, travelMutationResultSchema } = await this.contracts(import("../../contracts/travel"))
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