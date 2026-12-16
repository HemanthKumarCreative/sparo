import { DeviceGate } from "../components/device-gate"
import { MarketingLanding } from "../components/marketing-landing"
import { mapConfig } from "../../map-config.mjs"

export const dynamic = "force-dynamic"

export default function Page() {
  return (
    <DeviceGate mapConfig={mapConfig()}>
      <MarketingLanding />
    </DeviceGate>
  )
}
