import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { Outfit, Work_Sans } from "next/font/google"
import "maplibre-gl/dist/maplibre-gl.css"
import "./globals.css"
import "./workspace.css"
import { ServiceWorkerRegister } from "../components/service-worker-register"

const outfit = Outfit({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-outfit",
})

const workSans = Work_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-work-sans",
})

export const metadata: Metadata = {
  title: "Sparo · Share a Spare, Save Every Mile",
  description:
    "Heading out from the same spot? Sparo matches commuters starting at the same point with spare seats heading toward their drop-off—cutting fuel waste, traffic, and daily travel costs in one shared ride.",
  robots: { index: false, follow: false },
  applicationName: "Sparo",
  appleWebApp: {
    capable: true,
    title: "Sparo",
    statusBarStyle: "default",
  },
  manifest: "/manifest.webmanifest",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F766E",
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
