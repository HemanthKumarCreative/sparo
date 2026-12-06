import { RiderApp } from "../components/rider-app";
import { mapConfig } from "../../map-config.mjs";
export const dynamic = "force-dynamic";
export default function Page() {
  return <RiderApp mapConfig={mapConfig()} />;
}
