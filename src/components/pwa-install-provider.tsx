"use client"

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { getInstallController, type InstallResult, type InstallState } from "../lib/pwa-guide"

const DISMISS_KEY = "sparo.install-hint.dismissed"
type InstallContextValue = InstallState & {
  hintDismissed: boolean
  dismissHint: () => void
  requestInstall: (options?: { shortcut?: boolean }) => Promise<InstallResult>
  launchApp: () => Promise<void>
}
const serverState: InstallState = {
  path: "unsupported", standalone: false, status: "idle", message: "", canInstall: false, canLaunch: false,
  done: false, busy: false, handoff: { url: "", intent: "" },
}
const InstallContext = createContext<InstallContextValue>({
  ...serverState, hintDismissed: false, dismissHint: () => {}, requestInstall: async () => "none", launchApp: async () => {},
})

const subscribe = (notify: () => void) => getInstallController().subscribe(notify)
const getSnapshot = () => getInstallController().getState()
const getServerSnapshot = () => serverState
const launchApp = () => getInstallController().launch()

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [hintDismissed, setHintDismissed] = useState(false)
  const dismissHint = useCallback(() => {
    setHintDismissed(true)
    try { sessionStorage.setItem(DISMISS_KEY, "1") } catch { /* In-memory dismissal still applies. */ }
  }, [])
  useEffect(() => {
    try { setHintDismissed(sessionStorage.getItem(DISMISS_KEY) === "1") } catch { /* Storage is optional. */ }
  }, [])
  const requestInstall = useCallback(async (options?: { shortcut?: boolean }) => {
    const result = await getInstallController().install(options)
    if (result === "dismissed") dismissHint()
    return result
  }, [dismissHint])
  return (
    <InstallContext.Provider value={{ ...state, dismissHint, hintDismissed, requestInstall, launchApp }}>
      {children}
    </InstallContext.Provider>
  )
}

export const usePwaInstall = () => useContext(InstallContext)
