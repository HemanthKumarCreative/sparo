"use client"

import { useEffect, useId, useRef, useState } from "react"
import { detectInstallPath, installHelp, type InstallPath } from "../lib/pwa-guide"
import { Button } from "./ui"
import { Dialog } from "./ui/dialog"
import { usePwaInstall } from "./pwa-install-provider"

export function PwaInstallHint() {
  const install = usePwaInstall()
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [path, setPath] = useState<InstallPath>("unsupported")
  const help = installHelp[path]

  useEffect(() => {
    setPath(
      detectInstallPath(
        navigator.userAgent,
        navigator.platform,
        navigator.maxTouchPoints,
      ),
    )
  }, [])

  useEffect(() => {
    if (install.status === "dismissed" || install.status === "unavailable") {
      setSheetOpen(true)
    }
  }, [install.status])

  useEffect(() => {
    const current = dialog.current
    if (!sheetOpen || !current) return
    const previous = document.activeElement as HTMLElement | null
    if (!current.open) current.showModal()
    closeButton.current?.focus()
    return () => {
      if (current.open) current.close()
      ;(opener.current ?? previous)?.focus()
    }
  }, [sheetOpen])

  if (install.standalone || install.status === "installed") return null

  const handleInstall = () => {
    if (install.promptAvailable) {
      void install.requestInstall()
      return
    }
    setSheetOpen(true)
  }

  const statusText =
    install.status === "accepted"
      ? "Installation was requested. Check your device for the Savari icon."
      : install.status === "dismissed"
        ? "Installation was dismissed. Follow the steps for this browser."
        : install.status === "unavailable"
          ? "The browser prompt is unavailable. Follow the steps for this browser."
          : ""

  return (
    <section className="install-hint" aria-label="Savari installation">
      {install.promptAvailable && !install.hintDismissed && (
        <p>Keep Savari on your device for quicker access.</p>
      )}
      <div className="guide-controls">
        <Button ref={opener} type="button" onClick={handleInstall}>
          Install Savari
        </Button>
        {install.promptAvailable && !install.hintDismissed && (
          <Button
            type="button"
            emphasis="outline"
            intent="neutral"
            onClick={install.dismissHint}
          >
            Not now
          </Button>
        )}
      </div>
      {statusText ? <p role="status">{statusText}</p> : null}
      <Dialog
        ref={dialog}
        className="install-sheet bottom-sheet"
        aria-labelledby={titleId}
        onClose={() => setSheetOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setSheetOpen(false)
        }}
      >
        <div className="bottom-sheet-handle" aria-hidden="true" />
        <h2 id={titleId}>{help.title}</h2>
        <ol>
          {help.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <Button
          ref={closeButton}
          type="button"
          onClick={() => setSheetOpen(false)}
        >
          Close
        </Button>
      </Dialog>
    </section>
  )
}
