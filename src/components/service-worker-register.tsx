"use client"

import { useEffect, useRef } from "react"
import { bindUpdates } from "../lib/site-controls.js"

export function ServiceWorkerRegister() {
  const banner = useRef<HTMLElement>(null)
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && banner.current) {
      return bindUpdates(banner.current)
    }
  }, [])

  return (
    <aside ref={banner} className="pwa-update-banner" aria-label="Savari update" hidden>
      <span>A Savari update is ready. Save your work before reloading.</span>
      <button type="button" className="site-button site-button-primary" data-activate>
        Update and reload
      </button>
      <button type="button" className="site-button site-button-outline" data-dismiss>
        Later
      </button>
    </aside>
  )
}
