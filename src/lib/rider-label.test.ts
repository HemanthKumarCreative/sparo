import { expect, it } from "vitest"
import { riderLabel, otherRiders } from "./rider-label"

const riders = ["host", "second", "third"].map(riderId => ({ riderId }))

it("uses the full ride order for reports and feedback regardless of who is signed in", () => {
  for (const self of riders) {
    const choices = otherRiders(riders, self.riderId)
    expect(choices).toHaveLength(2)
    expect(choices.find(item => item.riderId === self.riderId)).toBeUndefined()
    for (const choice of choices)
      expect(choice.label).toBe(riderLabel(choice.riderId, self.riderId, riders))
  }
  expect(otherRiders(riders, "host")[0]).toEqual({ riderId: "second", label: "Co-rider 2" })
  expect(otherRiders(riders, "second")[1]).toEqual({ riderId: "third", label: "Co-rider 3" })
  expect(riderLabel("left", "host", riders)).toBe("Rider")
})
