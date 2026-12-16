import RiderWorkspace from "../../components/rider-workspace"
import { mapConfig } from "../../../map-config.mjs"

export const dynamic = "force-dynamic"

export default function AppPage() {
  return <RiderWorkspace mapConfig={mapConfig()} />
}
