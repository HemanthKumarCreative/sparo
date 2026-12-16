"use client"

import { useSyncExternalStore } from "react"

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify)
  window.addEventListener("offline", notify)
  return () => {
    window.removeEventListener("online", notify)
    window.removeEventListener("offline", notify)
  }
}
const online = () => navigator.onLine

export function NetworkNotice() {
  const connected = useSyncExternalStore(subscribe, online, () => true)
  if (connected) return null
  return (
    <div className="network-notice" role="status">
      <strong>You’re offline.</strong> Ride information may be out of date. Connect before making changes.
    </div>
  )
}
