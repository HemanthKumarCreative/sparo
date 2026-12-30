"use client"

import { useEffect, useId, useRef, useState } from "react"
import { copyInstallLink, installSheet } from "../lib/pwa-guide"
import { Button } from "./ui"
import { Dialog } from "./ui/dialog"
import { usePwaInstall } from "./pwa-install-provider"

type SheetMode = "closed" | "guide" | "shortcut"

export function PwaInstallHint() {
  const install = usePwaInstall()
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const chromeLink = useRef<HTMLAnchorElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [sheet, setSheet] = useState<SheetMode>("closed")
  const [copied, setCopied] = useState("")
  const view = installSheet(install, sheet === "shortcut")
  const sheetOpen = sheet !== "closed" && !install.done

  useEffect(() => {
    const current = dialog.current
    if (!sheetOpen || !current) return
    const previous = document.activeElement as HTMLElement | null
    if (!current.open) current.showModal()
    ;(chromeLink.current ?? closeButton.current)?.focus()
    return () => {
      if (current.open) current.close()
      ;(opener.current ?? previous)?.focus()
    }
  }, [sheetOpen])

  useEffect(() => {
    if (sheet === "shortcut") closeButton.current?.focus()
  }, [sheet])

  if (install.standalone) return null

  const handleInstall = async (shortcut = false) => {
    const result = await install.requestInstall({ shortcut })
    if (result === "busy") return
    setCopied("")
    setSheet(result === "guide" ? (shortcut ? "shortcut" : "guide") : "closed")
  }
  const handleCopy = async () => setCopied(await copyInstallLink(install.handoff.url))
  const handleClose = () => setSheet("closed")
  const showHint = install.canInstall && !install.hintDismissed && install.path !== "android-other"

  return (
    <section className="install-hint" aria-label="Savari installation">
      {showHint && <p>Keep Savari on your device for quicker access.</p>}
      {install.message ? <p role="status">{install.message}</p> : null}
      {!install.done && (
        <div className="guide-controls">
          <Button ref={opener} type="button" onClick={() => handleInstall()}>
            Install Savari
          </Button>
          {showHint && (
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
      )}
      {install.canLaunch && (
        <Button type="button" onClick={() => install.launchApp()}>
          Open app
        </Button>
      )}
      <Dialog
        ref={dialog}
        className="install-sheet bottom-sheet"
        aria-labelledby={titleId}
        onClose={handleClose}
        onClick={(event) => {
          if (event.target === event.currentTarget) handleClose()
        }}
      >
        <div className="bottom-sheet-handle" aria-hidden="true" />
        <h2 id={titleId}>{view.title}</h2>
        <ol data-plain={view.handoff || undefined}>
          {view.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {copied ? <p className="install-sheet-note" role="status">{copied}</p> : null}
        <div className="install-sheet-actions">
          {view.installNow && (
            <Button type="button" onClick={() => handleInstall()}>Install now</Button>
          )}
          {view.handoff && (
            <>
              <a ref={chromeLink} className="button" data-emphasis="solid" href={install.handoff.intent}>
                Open in Chrome
              </a>
              <Button type="button" emphasis="outline" onClick={handleCopy}>Copy link</Button>
            </>
          )}
          {view.shortcut && (
            <Button type="button" emphasis="outline" intent="neutral" onClick={() => handleInstall(true)}>
              Add a shortcut instead
            </Button>
          )}
          <Button
            ref={closeButton}
            type="button"
            emphasis={view.handoff || view.installNow ? "outline" : "solid"}
            intent="neutral"
            onClick={handleClose}
          >
            Close
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
