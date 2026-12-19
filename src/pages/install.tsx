import type { GetServerSideProps } from "next"
import { detectInstallGuide, type GuideId } from "../lib/pwa-guide"
import { InstallGuide } from "../components/install-guide"
import { PwaInstallProvider } from "../components/pwa-install-provider"
import { PublicHead } from "../components/public-head"
import { ServiceWorkerRegister } from "../components/service-worker-register"

type InstallProps = { initialGuide: GuideId }

// Match the first step to the device before paint. The client also checks
// touch capabilities and restores a manual choice from this tab.
export const getServerSideProps: GetServerSideProps<InstallProps> = async ({ req }) => {
  const ua = req.headers["user-agent"] ?? ""
  const initialGuide = detectInstallGuide(ua, /Macintosh/i.test(ua) ? "MacIntel" : "", 0)
  return { props: { initialGuide } }
}

export default function InstallPage({ initialGuide }: InstallProps) {
  return (
    <>
      <PublicHead title="Install guide · Sparo" />
      <PwaInstallProvider><InstallGuide initialGuide={initialGuide} /></PwaInstallProvider>
      <ServiceWorkerRegister />
    </>
  )
}
