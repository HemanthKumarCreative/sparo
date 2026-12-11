"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  APP_VIEWPORT_QUERY,
  TOUCH_PRIMARY_QUERY,
  STANDALONE_QUERY,
  canUseRiderApp,
} from "../lib/device"
import { MarketingLanding } from "./marketing-landing"

type GateMode = "loading" | "app" | "marketing"

export const DeviceGate = ({ children }: { children: ReactNode }) => {
  const [mode, setMode] = useState<GateMode>("loading")

  useEffect(() => {
    const sync = () => {
      setMode(canUseRiderApp() ? "app" : "marketing")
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

  if (mode === "loading") {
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

  if (mode === "marketing") {
    return <MarketingLanding />
  }

  return children
}
