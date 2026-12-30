import type { IconName } from "../lib/icons"

export type FeatureCard = {
  title: string
  detail: string
  icon: IconName
}

export const steps: readonly FeatureCard[] = [
  {
    title: "Set your route",
    detail: "Confirm pickup, destination and when you want to leave.",
    icon: "pin",
  },
  {
    title: "Review matches",
    detail: "Compare pickup time, extra travel and free seats before you ask to join.",
    icon: "users",
  },
  {
    title: "Coordinate together",
    detail: "After the ride is confirmed, use chat to arrange the cab and check your share.",
    icon: "chat",
  },
]

export const trustPoints: readonly FeatureCard[] = [  {
    title: "Private by default",
    detail: "Trip drafts stay private until you share a location or family link.",
    icon: "shield",
  },
  {
    title: "Clear about matches",
    detail: "Ride fit helps you compare options. It does not confirm identity or a seat.",
    icon: "route",
  },
  {
    title: "Riders arrange the cab",
    detail: "After you join, chat with co-riders and review the fare split.",
    icon: "compass",
  },
]

export const heroBeats = [
  {
    caption: "Set your route",
    image: "/previews/hero-plan.webp",
    alt: "Savari demo showing the route planner and destination map",
  },
  {
    caption: "Compare pickup times",
    image: "/previews/hero-matches.webp",
    alt: "Savari demo showing a matching ride with pickup time, seats free, and a request to join",
  },
  {
    caption: "Coordinate with co-riders",
    image: "/previews/hero-ride.webp",
    alt: "Savari demo showing the shared ride, join requests, and cab booking",
  },
] as const

export const questions = [
  [
    "Can I upload a travel ticket?",
    "Ticket upload is not available yet. Enter and confirm your locations and departure details yourself.",
  ],
  [
    "Does a match reserve a seat?",
    "No. Review the ride, then use the join or request action shown. The ride status tells you when you are confirmed.",
  ],
  [
    "How is the cab fare handled?",
    "Riders arrange the cab and enter the fare for a split. UPI confirmations are recorded by the people involved. Savari does not verify bank transfers.",
  ],
  [
    "What can a family member see?",
    "A link you share shows read-only progress and approximate areas. It does not include chat, payments or other riders’ exact locations.",
  ],
] as const

