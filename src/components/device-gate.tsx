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

  if (mode === "loading") return <Opening />
  if (mode === "marketing") return children
  return <RiderWorkspace mapConfig={mapConfig} />
}

function Opening() {
    return (
      <div
        className="grid min-h-[100dvh] place-items-center gap-3 bg-background px-6"
        role="status"
        aria-live="polite"
      >
        <span className="inline-grid size-12 place-items-center rounded-2xl bg-primary text-on-primary">
          <span className="size-6 animate-pulse rounded-full bg-on-primary/30" />
        </span>
        <p className="font-display text-sm font-semibold text-muted">
          Opening Sparo…
        </p>
      </div>
    )
}
