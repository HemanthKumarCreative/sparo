import type { Profile } from "@costride/shared"

export const genderLabels: Record<Profile["gender"], string> = {
  UNDISCLOSED: "Prefer not to say",
  WOMAN: "Woman",
  MAN: "Man",
  OTHER: "Another identity",
}
