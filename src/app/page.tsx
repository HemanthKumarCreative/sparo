import { DeviceGate } from "../components/device-gate"
import { RiderApp } from "../components/rider-app"
import { mapConfig } from "../../map-config.mjs"

export const dynamic = "force-dynamic"

export default function Page() {
  return (
    <DeviceGate>
      <RiderApp mapConfig={mapConfig()} />
    </DeviceGate>
  )
}
