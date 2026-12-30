import { expect, it } from "vitest"
import { placeLines, readableAddress } from "./place-label"

it("splits a named place from the rest of its address", () => {
  expect(placeLines("Hotel Leela, No. 23, HAL Old Airport Rd, Bengaluru")).toEqual({
    primary: "Hotel Leela",
    secondary: "No. 23, HAL Old Airport Rd, Bengaluru",
  })
})

it("keeps a leading house number with its street", () => {
  expect(placeLines("6-560, 3rd Cross Rd, Kodihalli")).toEqual({
    primary: "6-560, 3rd Cross Rd",
    secondary: "Kodihalli",
  })
  expect(placeLines("No 314, SY 49, Margondanahalli, Bengaluru")).toEqual({
    primary: "No 314, SY 49, Margondanahalli",
    secondary: "Bengaluru",
  })
})

it("leaves a single-part label whole", () => {
  expect(placeLines("MG Road Metro Station")).toEqual({ primary: "MG Road Metro Station", secondary: "" })
})

it("drops addresses that are only coordinates", () => {
  expect(readableAddress("12.97, 77.59")).toBe("")
  expect(readableAddress(undefined)).toBe("")
  expect(readableAddress(" 23, MG Road ")).toBe("23, MG Road")
})
