"use client"
import "maplibre-gl/dist/maplibre-gl.css"
import { useEffect, useRef, useState } from "react"
import type { Map as LibreMap, Marker } from "maplibre-gl"
import type { Point } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import { stitchRouteToPins } from "../lib/route-display"
import { mapStyle } from "../lib/map-style"
import { Button, Status } from "./ui"
import { MapCredits } from "./map-credits"
import { Icon } from "./workspace-ui"

type Stop = { point: Point; label: string }
type LngLat = [number, number]

/** Ensure the polyline meets both pin markers (road snap can leave a gap). */
const continuousCoordinates = (
  pickup: Point,
  drop: Point,
  geometry?: LngLat[],
): LngLat[] => {
  const start: LngLat = [pickup.lng, pickup.lat]
  const end: LngLat = [drop.lng, drop.lat]
  if (!geometry || geometry.length < 2) return [start, end]
  return stitchRouteToPins(geometry, start, end)
}

const line = (pickup: Point, drop: Point, geometry?: LngLat[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: {
    type: "LineString" as const,
    coordinates: continuousCoordinates(pickup, drop, geometry),
  },
})

// Leave room above the markers and below for attribution on short phone maps.
const fitOptions = {
  padding: { top: 56, right: 44, bottom: 44, left: 44 },
  maxZoom: 15,
  duration: 0,
}

const pin = (kind: "pickup" | "drop") => {
  const root = document.createElement("div")
  root.className = "route-pin"
  root.dataset.kind = kind
  root.setAttribute("aria-hidden", "true")
  root.innerHTML =
    `<span class="route-pin-label">${kind === "pickup" ? "Pickup" : "Drop"}</span>` +
    `<span class="route-pin-stem"></span>` +
    `<span class="route-pin-head"><span class="route-pin-dot"></span></span>`
  return root
}

export function TripContextMap({
  compact = false,
  pickup,
  drop,
  geometry,
  config,
  onEdit,
}: {
  compact?: boolean
  pickup: Stop
  drop: Stop
  geometry?: [number, number][]
  config: MapConfig | null
  onEdit: (kind: "pickup" | "drop") => void
}) {
  const [showMap, setShowMap] = useState(false)
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  useEffect(() => {
    if (!compact || showMap) map.current?.resize()
  }, [compact, showMap])
  const markers = useRef<Marker[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  )
  const [attempt, setAttempt] = useState(0)
  const pickupKey = `${pickup.point.lat},${pickup.point.lng}`
  const dropKey = `${drop.point.lat},${drop.point.lng}`
  const geometryKey = geometry?.map((pair) => pair.join(",")).join(";") ?? ""

  useEffect(() => {
    if (!config || !element.current) return
    let cancelled = false
    let failed = false
    let loaded = false
    setStatus("loading")
    const timeout = setTimeout(() => {
      if (!cancelled) {
        failed = true
        setStatus("failed")
      }
    }, 12000)
    void import("maplibre-gl").then(
      ({ Map, LngLatBounds, Marker, setWorkerUrl, getVersion }) => {
        if (cancelled || !element.current) return
        setWorkerUrl(`/vendor/maplibre-worker-${getVersion()}.mjs`)
        const bounds = new LngLatBounds()
        bounds.extend([pickup.point.lng, pickup.point.lat])
        bounds.extend([drop.point.lng, drop.point.lat])
        const instance = new Map({
          container: element.current,
          style: mapStyle(config),
          bounds,
          fitBoundsOptions: fitOptions,
          minZoom: 0,
          maxZoom: 19,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: false,
          renderWorldCopies: true,
        })
        map.current = instance
        instance.touchZoomRotate.disableRotation()
        instance.getCanvas().setAttribute(
          "aria-label",
          `Route from ${pickup.label} to ${drop.label}. Drag to move the map. Pickup and drop are listed above.`,
        )
        const pickupMarker = new Marker({
          element: pin("pickup"),
          anchor: "bottom",
        }).setLngLat([pickup.point.lng, pickup.point.lat])
        const dropMarker = new Marker({
          element: pin("drop"),
          anchor: "bottom",
        }).setLngLat([drop.point.lng, drop.point.lat])
        markers.current = [pickupMarker, dropMarker]
        instance.on("load", () => {
          if (cancelled) return
          loaded = true
          const color = getComputedStyle(document.documentElement)
            .getPropertyValue("--color-primary")
            .trim()
          instance.addSource("context-route", {
            type: "geojson",
            data: line(pickup.point, drop.point, geometry),
          })
          instance.addLayer({
            id: "context-route",
            type: "line",
            source: "context-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color || "#0f766e", "line-width": 5 },
          })
          pickupMarker.addTo(instance)
          dropMarker.addTo(instance)
          clearTimeout(timeout)
          if (!failed) setStatus("ready")
        })
        instance.on("error", () => {
          if (!cancelled && !loaded) {
            failed = true
            clearTimeout(timeout)
            setStatus("failed")
          }
        })
      },
    )
    return () => {
      cancelled = true
      clearTimeout(timeout)
      markers.current.forEach((marker) => marker.remove())
      markers.current = []
      map.current?.remove()
      map.current = null
    }
    // Mount once per config retry. Point updates are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, attempt])

  useEffect(() => {
    const instance = map.current
    if (!instance || status !== "ready") return
    let cancelled = false
    void import("maplibre-gl").then(({ LngLatBounds, GeoJSONSource }) => {
      if (cancelled || map.current !== instance) return
      const source = instance.getSource("context-route")
      if (source instanceof GeoJSONSource)
        source.setData(line(pickup.point, drop.point, geometry))
      markers.current[0]?.setLngLat([pickup.point.lng, pickup.point.lat])
      markers.current[1]?.setLngLat([drop.point.lng, drop.point.lat])
      const bounds = new LngLatBounds()
      continuousCoordinates(pickup.point, drop.point, geometry).forEach(
        (pair) => bounds.extend(pair),
      )
      if (element.current?.clientWidth) instance.fitBounds(bounds, fitOptions)
    })
    return () => { cancelled = true }
    // Structurally equal stops are recreated by the planner on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupKey, dropKey, geometryKey, status, compact, showMap])

  useEffect(() => {
    if (status === "ready") map.current?.getCanvas().setAttribute("aria-label",
      `Route from ${pickup.label} to ${drop.label}. Drag to move the map.`)
  }, [pickup.label, drop.label, status])

  const chips = (
    <div className="route-place-chips">
      {(
        [
          ["pickup", "Pickup", pickup.label],
          ["drop", "Destination", drop.label],
        ] as const
      ).map(([kind, title, label]) => (
        <Button
          key={kind}
          type="button"
          emphasis="outline"
          className="route-place-chip"
          data-kind={kind}
          onClick={() => onEdit(kind)}
        >
          <span className="sr-only">Change </span>
          <span className="route-place-mark" data-kind={kind} aria-hidden="true" />
          <span className="route-place-copy">
            <span className="route-place-title">{title}</span>
            <span className="route-place-label">{label}</span>
          </span>
          <Icon name="pencil" size="sm" />
        </Button>
      ))}
    </div>
  )
  if (!config)
    return (
      <section className="route-no-map" aria-label="Your stops">
        {chips}
        <p className="field-help">Map unavailable. Select either stop to change it.</p>
      </section>
    )

  return (
    <div className="trip-review-map" data-compact={compact || undefined} data-expanded={showMap || undefined}>
      <Button type="button" className="route-map-toggle" emphasis="ghost"
        aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
        <span className="map-caption">{showMap ? "Hide route map" : "Show route map"}</span>
        <span className="short-screen-caption">{showMap ? "Hide stops and map" : "Show stops and map"}</span>
      </Button>
      {chips}
      <div className="map-frame" aria-busy={status === "loading"}>
        <div ref={element} className="location-map" />
        {status === "loading" && (
          <div className="map-message" role="status">
            Loading map…
          </div>
        )}
        <div className="map-attribution"><MapCredits config={config} /></div>
      </div>
      {status === "failed" && (
        <Status error>
          The map couldn’t load. Your pickup and drop are unchanged.{" "}
          <Button emphasis="outline" onClick={() => setAttempt((n) => n + 1)}>
            Retry map
          </Button>
        </Status>
      )}
      <p className="sr-only">
        Pickup {pickup.label}. Drop {drop.label}.
      </p>
    </div>
  )
}
