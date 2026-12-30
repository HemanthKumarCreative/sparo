import { headers } from "next/headers"
import { DeviceGate } from "../components/device-gate"
import { MarketingLanding } from "../components/marketing-landing"
import { mapConfig } from "../../map-config.mjs"
import { hasRideDeepLinkParam } from "../lib/ride-links"

export const dynamic = "force-dynamic"

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  // Start the phone layout in the first response. The gate still tracks the
  // actual viewport, primary pointer, installed mode and ride links.
  const requestHeaders = await headers()
  const phone = requestHeaders.get("sec-ch-ua-mobile") === "?1" ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(requestHeaders.get("user-agent") ?? "")
  return (
    <DeviceGate mapConfig={mapConfig()} initialApp={phone || hasRideDeepLinkParam(await searchParams)}>
      <MarketingLanding />
    </DeviceGate>
  )
}
