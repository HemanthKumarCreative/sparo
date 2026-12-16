"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "./ui"

export function ServiceWorkerRegister() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const updating = useRef(false)
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator))
      return
    let cancelled = false
    const listeners = new AbortController()
    const onController = () => {
      setWaiting(null)
      if (updating.current) {
        updating.current = false
        window.location.reload()
      }
    }
    navigator.serviceWorker.addEventListener("controllerchange", onController)
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (cancelled) return
        if (registration.waiting) setWaiting(registration.waiting)
        const observe = () => {
          const worker = registration.installing
          worker?.addEventListener(
            "statechange",
            () => {
              if (
                !cancelled &&
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setWaiting(registration.waiting ?? worker)
              }
            },
            { signal: listeners.signal },
          )
        }
        registration.addEventListener("updatefound", observe, {
          signal: listeners.signal,
        })
        if (registration.installing) observe()
      })
      .catch(() => {
        /* Installation remains available when supported by the browser. */
      })
    return () => {
      cancelled = true
      listeners.abort()
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onController,
      )
    }
  }, [])
  if (!waiting) return null
  return (
    <aside className="pwa-update-banner" aria-label="Sparo update">
      <span>A Sparo update is ready. Save your work before reloading.</span>
      <Button
        type="button"
        onClick={() => {
          updating.current = true
          waiting.postMessage({ type: "ACTIVATE_UPDATE" })
        }}
      >
        Update and reload
      </Button>
      <Button
        type="button"
        emphasis="outline"
        intent="neutral"
        onClick={() => setWaiting(null)}
      >
        Later
      </Button>
    </aside>
  )
}
