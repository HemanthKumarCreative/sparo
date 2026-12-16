import { MarketingLanding } from "../../components/marketing-landing"

export const metadata = {
  title: "Sparo · Shared travel coordination",
  description: "Plan your route, review compatible rides and coordinate a shared cab with Sparo.",
  robots: { index: true, follow: true },
  openGraph: {
    title: "Sparo · Shared travel coordination",
    description: "Plan your route, review compatible rides and coordinate a shared cab with Sparo.",
    type: "website",
  },
}

export default function WelcomePage() {
  return <MarketingLanding />
}
