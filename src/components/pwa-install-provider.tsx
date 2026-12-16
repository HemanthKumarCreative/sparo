"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"

type InstallEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}
const DISMISS_KEY = "sparo.install-hint.dismissed"
type InstallStatus = "idle" | "accepted" | "dismissed" | "installed" | "unavailable"
type InstallContextValue = {
  standalone: boolean
  promptAvailable: boolean
  hintDismissed: boolean
  dismissHint: () => void
  status: InstallStatus
  requestInstall: () => Promise<void>
}
const InstallContext = createContext<InstallContextValue>({
  standalone: false, promptAvailable: false, hintDismissed: false, dismissHint: () => {}, status: "idle", requestInstall: async () => {},
})

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [event, setEvent] = useState<InstallEvent | null>(null)
  const [standalone, setStandalone] = useState(false)
  const [status, setStatus] = useState<InstallStatus>("idle")
  const [hintDismissed, setHintDismissed] = useState(false)
  const pending = useRef<InstallEvent | null>(null)
  const installed = useRef(false)
  const dismissHint = useCallback(() => {
    setHintDismissed(true)
    try { sessionStorage.setItem(DISMISS_KEY, "1") } catch { /* In-memory dismissal still applies. */ }
  }, [])
  useEffect(() => {
    try { setHintDismissed(sessionStorage.getItem(DISMISS_KEY) === "1") } catch { /* Storage is optional. */ }
    const media = window.matchMedia("(display-mode: standalone)")
    const inApp = () => media.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    const sync = () => {
      setStandalone(inApp())
      if (inApp()) {
        pending.current = null
        setEvent(null)
      }
    }
    const capture = (next: Event) => {
      next.preventDefault()
      if (installed.current || pending.current || inApp()) return
      setEvent(next as InstallEvent)
      setStatus("idle")
    }
    const onInstalled = () => {
      installed.current = true
      pending.current = null
      setEvent(null)
      setStatus("installed")
    }
    sync()
    media.addEventListener("change", sync)
    window.addEventListener("beforeinstallprompt", capture)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      media.removeEventListener("change", sync)
      window.removeEventListener("beforeinstallprompt", capture)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])
  const requestInstall = useCallback(async () => {
    if (!event || pending.current || installed.current || standalone) return
    pending.current = event
    setEvent(null)
    try {
      await event.prompt()
      const choice = await event.userChoice
      if (pending.current !== event) return
      if (choice.outcome === "dismissed") dismissHint()
      setStatus(choice.outcome)
    } catch {
      if (pending.current === event) setStatus("unavailable")
    } finally {
      if (pending.current === event) pending.current = null
    }
  }, [event, standalone, dismissHint])
  return (
    <InstallContext.Provider value={{ standalone, dismissHint, hintDismissed, promptAvailable: !!event, status, requestInstall }}>
      {children}
    </InstallContext.Provider>
  )
}

export const usePwaInstall = () => useContext(InstallContext)
