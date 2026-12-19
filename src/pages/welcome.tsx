import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { InferGetStaticPropsType, PageConfig } from "next"
import { PublicHead } from "../components/public-head"
import { MarketingLanding } from "../components/marketing-landing"
import { ServiceWorkerRegister } from "../components/service-worker-register"

// A static document with ordinary links, native FAQs and two small controls.
// Limit the Pages Router's runtime opt-out to this standalone public URL.
export const config: PageConfig = { unstable_runtimeJS: false }

const title = "Sparo · Shared travel coordination"

export async function getStaticProps() {
  // Inline only the checked-in browser module. No request or user content
  // enters this script. In development Next hydrates the components for HMR.
  const controls = process.env.NODE_ENV === "production"
    ? await readFile(join(process.cwd(), "src/lib/site-controls.js"), "utf8")
    : ""
  return { props: { controls } }
}

export default function WelcomePage({ controls }: InferGetStaticPropsType<typeof getStaticProps>) {
  return (
    <>
      <PublicHead title={title} index />
      <MarketingLanding />
      <ServiceWorkerRegister />
      {controls && (
        <script type="module" dangerouslySetInnerHTML={{ __html: `${controls}
          bindPreview(document.querySelector(".preview-panel"))
          bindUpdates(document.querySelector(".pwa-update-banner"))
        ` }} />
      )}
    </>
  )
}
