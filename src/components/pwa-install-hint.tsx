"use client"

import { Button } from "./ui"
import { usePwaInstall } from "./pwa-install-provider"

export function PwaInstallHint() {
  const install = usePwaInstall()
  if (install.standalone || install.status === "installed") return null
  return (
    <section className="install-hint" aria-label="Sparo installation">
      {install.promptAvailable && !install.hintDismissed && (
        <>
          <p>Keep Sparo on your device for quicker access.</p>
          <div className="guide-controls">
            <Button
              type="button"
              onClick={() => void install.requestInstall()}
            >
              Install app
            </Button>
            <Button
              type="button"
              emphasis="outline"
              intent="neutral"
              onClick={install.dismissHint}
            >
              Not now
            </Button>
          </div>
        </>
      )}
      <a href="/install" target="_blank" rel="noopener noreferrer">
        View install guide <span className="sr-only">(new tab)</span>
      </a>
    </section>
  )
}
