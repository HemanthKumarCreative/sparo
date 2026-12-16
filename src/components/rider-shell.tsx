import type { ReactNode } from "react"
import "maplibre-gl/dist/maplibre-gl.css"
import "../app/workspace-styles.css"
import { PwaInstallProvider } from "./pwa-install-provider"

export function RiderShell({ children }: { children: ReactNode }) {
  return (
    <PwaInstallProvider>
      <div className="rider-viewport">
        <div className="rider-shell app-phone">{children}</div>
      </div>
    </PwaInstallProvider>
  )
}
