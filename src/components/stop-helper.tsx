"use client"
import { useCallback, useState } from "react"
import type { BookingView } from "@costride/shared"
import { Button, Status } from "./ui"

export function StopHelper({
  booking,
  actorId,
}: {
  booking: BookingView
  actorId: string
}) {
  const [copyMessage, setCopyMessage] = useState("")
  const names = new Map(
    booking.members.map((m) => [
      m.id,
      m.id === actorId ? "You" : m.displayName,
    ]),
  )
  const handleCopyStops = useCallback(async () => {
    setCopyMessage("")
    try {
      await navigator.clipboard.writeText(booking.stopListText)
      setCopyMessage("Stop list copied. Paste into your cab app and confirm capacity.")
    } catch {
      setCopyMessage("Copy failed. Select the text below and copy manually.")
    }
  }, [booking.stopListText])
  return (
    <section aria-label="Cab stop helper" className="stop-helper">
      <h3>Stops for the cab app</h3>
      <p className="field-help">
        Copy every pickup and drop in order. CoStride does not book or track the cab.
      </p>
      <ol className="stop-list">
        {booking.orderedStops.map((stop, i) => (
          <li key={`${stop.riderId}:${stop.kind}`}>
            <strong>
              {i + 1}. {stop.kind === "PICKUP" ? "Pickup" : "Drop-off"} ·{" "}
              {names.get(stop.riderId)}
            </strong>
            <p>{stop.point.label}</p>
            <p className="coordinates">
              {stop.point.lat.toFixed(6)}, {stop.point.lng.toFixed(6)}
            </p>
          </li>
        ))}
      </ol>
      <Button type="button" emphasis="outline" onClick={() => void handleCopyStops()}>
        Copy all stops
      </Button>
      {copyMessage && <Status>{copyMessage}</Status>}
      <pre className="stop-copy" aria-label="Plain-text stop list">
        {booking.stopListText}
      </pre>
    </section>
  )
}