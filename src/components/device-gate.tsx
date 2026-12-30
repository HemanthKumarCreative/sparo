"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  APP_VIEWPORT_QUERY,
  TOUCH_PRIMARY_QUERY,
  STANDALONE_QUERY,
  canUseRiderApp,
} from "../lib/device"
import dynamic from "next/dynamic"
import type { MapConfig } from "../../map-config.mjs"
import { hasRideDeepLink } from "../lib/ride-links"

const RiderWorkspace = dynamic(() => import("./rider-workspace"), {
  loading: () => <Opening />,
})

type GateMode = "loading" | "app" | "marketing"

/**
 * Desktop/laptop browsers → marketing, except when opening a ride link.
 * Phone/tablet/PWA → rider app inside the app-phone shell so container
 * queries, fixed chrome, and Plan a ride layout keep working.
 */
export const DeviceGate = ({ children, mapConfig, initialApp }: {
  children: ReactNode
  mapConfig: MapConfig | null
  initialApp: boolean
}) => {
  const [mode, setMode] = useState<GateMode>(initialApp ? "app" : "loading")

  useEffect(() => {
    const sync = () => {
      setMode(canUseRiderApp() || hasRideDeepLink() ? "app" : "marketing")
    }
    sync()

    const queries = [
      window.matchMedia(APP_VIEWPORT_QUERY),
      window.matchMedia(TOUCH_PRIMARY_QUERY),
      window.matchMedia(STANDALONE_QUERY),
    ]
    for (const query of queries) {
      query.addEventListener("change", sync)
    }
    return () => {
      for (const query of queries) {
        query.removeEventListener("change", sync)
      }
    }
  }, [])

  if (mode === "app") return <RiderWorkspace mapConfig={mapConfig} />
  // Before hydration, CSS in public-site.css picks the side that matches the device.
  return (
    <div className="device-gate" data-pending={mode === "loading" || undefined}>
      {mode === "loading" && <Opening />}
      <div className="device-gate-site">{children}</div>
    </div>
  )
}

const openingBar = "block rounded-[var(--radius-control)] bg-border/70 motion-safe:animate-pulse"

// Shown before the workspace stylesheet loads, so it uses utilities only.
const Opening = () => (
  <div className="device-gate-app flex min-h-[100dvh] flex-col bg-background" role="status" aria-live="polite">
    <span className="sr-only">Opening Savari…</span>
    <div className="flex min-h-15 shrink-0 items-center border-b border-border bg-surface px-4" aria-hidden="true">
      <span className={`${openingBar} h-7 w-28`} />
    </div>
    <div className="mx-auto grid w-full max-w-md flex-1 content-center gap-4 px-4 py-6" aria-hidden="true">
      <span className={`${openingBar} h-9 w-3/4`} />
      <span className={`${openingBar} h-5 w-full`} />
      <span className={`${openingBar} mt-2 h-12 w-full`} />
      <span className={`${openingBar} h-12 w-full`} />
    </div>
  </div>
)
