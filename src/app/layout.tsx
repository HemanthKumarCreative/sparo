import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { outfit, workSans } from "../lib/site-fonts"
import { BRAND_NAME, BRAND_TAGLINE } from "../components/brand"
import "./base.css"
import "./public-site.css"
import { ServiceWorkerRegister } from "../components/service-worker-register"
import { installCaptureScript } from "../lib/pwa-guide"

export const metadata: Metadata = {
  title: `${BRAND_NAME} · ${BRAND_TAGLINE}`,
  description:
    `Plan your route, review compatible rides and coordinate a shared cab with ${BRAND_NAME}.`,
  robots: { index: false, follow: false },
  applicationName: BRAND_NAME,
  appleWebApp: {
    capable: true,
    title: BRAND_NAME,
    statusBarStyle: "default",
  },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/apple-touch-icon.png" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#08665C",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={`${outfit.variable} ${workSans.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: installCaptureScript }} />
      </head>
      <body className="bg-background font-body text-ink antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
