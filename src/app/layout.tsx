import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { outfit, workSans } from "../lib/site-fonts"
import "./base.css"
import "./public-site.css"
import { ServiceWorkerRegister } from "../components/service-worker-register"

export const metadata: Metadata = {
  title: "Sparo · Share a Spare, Save Every Mile",
  description:
    "Plan your route, review compatible rides and coordinate a shared cab with Sparo.",
  robots: { index: false, follow: false },
  applicationName: "Sparo",
  appleWebApp: {
    capable: true,
    title: "Sparo",
    statusBarStyle: "default",
  },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/apple-touch-icon.png" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#08665C",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={`${outfit.variable} ${workSans.variable}`}>
      <body className="bg-background font-body text-ink antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
