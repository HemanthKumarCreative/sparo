import type { MapConfig } from "../../map-config.mjs"
import { RiderApp } from "./rider-app"
import { RiderShell } from "./rider-shell"

export default function RiderWorkspace({ mapConfig }: { mapConfig: MapConfig | null }) {
  return <RiderShell><RiderApp mapConfig={mapConfig} /></RiderShell>
}
