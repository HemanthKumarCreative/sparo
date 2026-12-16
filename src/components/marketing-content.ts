import type { IconName } from "../lib/icons"

export const steps: readonly {
  title: string
  detail: string
  icon: IconName
  image: string
  alt: string
}[] = [
  {
    title: "Set your route",
    detail:
      "Choose a pickup, destination and departure window. Confirm each location before reviewing your route.",
    icon: "pin",
    image: "/previews/plan.webp",
    alt: "Sparo demo showing the route planner and destination map",
  },
  {
    title: "Review matches",
    detail:
      "Compare compatible ride requests and their details. Review the available seats before requesting to join.",
    icon: "users",
    image: "/previews/matches.webp",
    alt: "Sparo demo showing a compatible ride and its available seats",
  },
  {
    title: "Coordinate together",
    detail:
      "Request to join or create a ride when available. Once confirmed, use the ride workspace to coordinate.",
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
