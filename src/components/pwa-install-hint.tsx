"use client"

import { useEffect, useState } from "react"
import { Button } from "./ui"

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

export const PwaInstallHint = () => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  )
  const [dismissed, setDismissed] = useState(false)
  const [standalone, setStandalone] = useState(false)

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)")
    const syncStandalone = () =>
      setStandalone(
        media.matches ||
          ("standalone" in navigator &&
            Boolean((navigator as Navigator & { standalone?: boolean }).standalone)),
      )
    syncStandalone()
    media.addEventListener("change", syncStandalone)

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    window.addEventListener("beforeinstallprompt", handleBeforeInstall)
    return () => {
      media.removeEventListener("change", syncStandalone)
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall)
    }
  }, [])

  if (standalone || dismissed || !deferred) return null

  const handleInstall = async () => {
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
  }

  return (
    <p className="mt-2 flex flex-wrap items-center gap-3 text-[0.8rem] text-[var(--color-muted)]">
      <span>Install CostRide on this device for quicker access.</span>
      <Button
        type="button"
        emphasis="outline"
        intent="neutral"
        className="!min-h-11 !px-3 !text-[0.8rem]"
        onClick={() => void handleInstall()}
        aria-label="Install CostRide"
      >
        Install app
      </Button>
      <Button
        type="button"
        emphasis="ghost"
        intent="neutral"
        className="!min-h-11 !px-2 !text-[0.8rem]"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss install hint"
      >
        Not now
      </Button>
    </p>
  )
}
