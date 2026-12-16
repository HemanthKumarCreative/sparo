import { InstallGuide } from "../../components/install-guide"
import { PwaInstallProvider } from "../../components/pwa-install-provider"

export const metadata = { title: "Install guide · Sparo" }

export default function InstallPage() {
  return <PwaInstallProvider><InstallGuide /></PwaInstallProvider>
}
