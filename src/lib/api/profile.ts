import { profileSchema, profileUpdateSchema, type ProfileUpdate } from "../../contracts/profiles"
import { RiderApiClient } from "./client"

export class ProfileApi extends RiderApiClient {
  async save(input: ProfileUpdate, key: string, signal: AbortSignal) {
    return profileSchema.parse(
      await this.request("me", {
        method: "PATCH",
        body: profileUpdateSchema.parse(input),
        key,
        signal,
      }),
    )
  }
}