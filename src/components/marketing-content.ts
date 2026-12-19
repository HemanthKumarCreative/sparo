import type { IconName } from "../lib/icons"

export const steps: readonly {
  shortLabel: string
  title: string
  detail: string
  icon: IconName
  image: string
  alt: string
}[] = [
  {
    shortLabel: "Route",
    title: "Set your route",
    detail:
      "Confirm your pickup and destination, then choose when to leave.",
    icon: "pin",
    image: "/previews/plan.webp",
    alt: "Sparo demo showing the route planner and destination map",
  },
  {
    shortLabel: "Matches",
    title: "Review matches",
    detail:
      "Check pickup times, extra travel and available seats before asking to join.",
    icon: "users",
    image: "/previews/matches.webp",
    alt: "Sparo demo showing a compatible ride and its available seats",
  },
  {
    shortLabel: "Ride",
    title: "Coordinate together",
    detail:
      "Once confirmed, use chat to arrange the cab and check your fare share.",
    icon: "chat",
    image: "/previews/ride.webp",
    alt: "Sparo demo showing the created ride and its coordination tabs",
  },
] as const

export const questions = [
  [
    "Can I upload a travel ticket?",
    "Ticket upload is not available yet. Enter and confirm your travel locations and departure details manually.",
  ],
  [
    "Does a match reserve a seat?",
    "No. Review the details and follow the join or request action shown. The ride status tells you when participation is confirmed.",
  ],
  [
    "How is the cab fare handled?",
    "Riders coordinate the cab and enter the fare for a split. UPI confirmations are recorded by the people involved. Sparo does not verify bank transfers.",
  ],
  [
    "What can a family member see?",
    "A link you choose to share shows read-only progress and approximate areas. It does not expose chat, payments or other riders’ exact locations.",
  ],
] as const
