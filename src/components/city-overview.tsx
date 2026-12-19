"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import type { Map as LibreMap } from "maplibre-gl"
import type { Point } from "@costride/shared"

import { overviewUrl } from "../lib/map-overview"

export const mapLabel = "Location map. Drag with one finger to move the pin, or use arrow keys and zoom controls. Place search is another way to choose."

// At the initial city camera this is a single frame from the same renderer.
// Keep the first gesture responsive while the interactive map starts underneath.
// Let MapLibre itself project the accumulated movement into a geographic point.
export function CityOverview({
  disabled, start, ready, map, zoomBy, onPan, onHandoff,
}: {
  disabled: boolean
  start: () => void
  ready: boolean
  map: RefObject<LibreMap | null>
  zoomBy: RefObject<((amount: number) => void) | null>
  onPan: (point: Point) => void
  onHandoff: () => void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [dragging, setDragging] = useState(false)
  const movement = useRef({ x: 0, y: 0, zoom: 0 })

  function move(x: number, y: number, zoom = 0) {
    if (disabled) return
    start()
    const change = movement.current
    change.x += x / 2 ** change.zoom
    change.y += y / 2 ** change.zoom
    change.zoom = Math.max(-11, Math.min(8, change.zoom + zoom))
    const image = surface.current?.firstElementChild as HTMLElement | null
    if (image) image.style.transform = `scale(${2 ** change.zoom}) translate(${change.x}px, ${change.y}px)`
  }

  useEffect(() => {
    const node = surface.current!
    const wheel = (event: WheelEvent) => {
      if (disabled) return
      event.preventDefault()
      move(0, 0, -Math.sign(event.deltaY) / 2)
    }
    zoomBy.current = delta => move(0, 0, delta)
    node.addEventListener("wheel", wheel, { passive: false })
    return () => {
      zoomBy.current = null
      node.removeEventListener("wheel", wheel)
    }
  }, [disabled, start, zoomBy])

  useEffect(() => {
    const instance = map.current
    if (!ready || !instance || dragging) return
    const { x, y, zoom } = movement.current
    const canvas = instance.getCanvas()
    if (!disabled && (x || y || zoom)) {
      const center = instance.unproject([canvas.clientWidth / 2 - x, canvas.clientHeight / 2 - y]).wrap()
      instance.jumpTo({ center, zoom: instance.getZoom() + zoom })
      if (Math.abs(x) + Math.abs(y) > 1) onPan({ lat: center.lat, lng: center.lng })
    }
    if (surface.current === document.activeElement) {
      instance.getContainer().inert = false
      canvas.focus({ preventScroll: true })
    }
    onHandoff()
  }, [ready, dragging, map, disabled, onPan, onHandoff])

  return (
    <div
      ref={surface}
      className="city-overview"
      aria-label={mapLabel}
      role="region"
      tabIndex={disabled ? -1 : 0}
      onFocus={start}
      onPointerDown={event => {
        if (disabled || event.button !== 0) return
        start()
        event.currentTarget.setPointerCapture(event.pointerId)
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        setDragging(true)
      }}
      onPointerMove={event => {
        const points = pointers.current
        const last = points.get(event.pointerId)
        if (!last) return
        const other = [...points.values()].find(point => point !== last)
        if (other) {
          const distance = (x: number, y: number) => Math.max(1, Math.hypot(other.x - x, other.y - y))
          move(0, 0, Math.log2(distance(event.clientX, event.clientY) / distance(last.x, last.y)))
        } else move(event.clientX - last.x, event.clientY - last.y)
        last.x = event.clientX
        last.y = event.clientY
      }}
      onLostPointerCapture={event => {
        pointers.current.delete(event.pointerId)
        if (!pointers.current.size) setDragging(false)
      }}
      onDoubleClick={() => move(0, 0, 1)}
      onKeyDown={event => {
        switch (event.key) {
          case "ArrowLeft": move(100, 0); break
          case "ArrowRight": move(-100, 0); break
          case "ArrowUp": move(0, 100); break
          case "ArrowDown": move(0, -100); break
          case "+": case "=": move(0, 0, 1); break
          case "-": move(0, 0, -1); break
          default: return
        }
        event.preventDefault()
      }}
    >
      <img src={overviewUrl} width="488" height="512" alt="" draggable={false} onError={start} />
    </div>
  )
}
