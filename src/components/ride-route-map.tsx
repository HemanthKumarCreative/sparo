"use client"
import { useEffect, useRef, useState } from "react"
import type { Map as LibreMap, Marker } from "maplibre-gl"
import type { Point } from "@costride/shared"
import type { MapConfig } from "../../map-config.mjs"
import { stitchRouteToPins } from "../lib/route-display"
import { mapStyle } from "../lib/map-style"
import { Button, Status } from "./ui"

type RideStop = {
  kind: "PICKUP" | "DROP"
  point: Point
  label: string
}

type LngLat = [number, number]

/** Keep the drawn line pinned to the first and last stop markers. */
const continuousCoordinates = (
  stops: RideStop[],
  geometry?: LngLat[],
): LngLat[] => {
  const start = stops[0]
  const end = stops.at(-1)
  if (!start || !end) return []
  const first: LngLat = [start.point.lng, start.point.lat]
  const last: LngLat = [end.point.lng, end.point.lat]
  if (!geometry || geometry.length < 2) {
    if (stops.length === 2) return [first, last]
    return stops.map((stop) => [stop.point.lng, stop.point.lat] as LngLat)
  }
  return stitchRouteToPins(geometry, first, last)
}

const lineFeature = (stops: RideStop[], geometry?: LngLat[]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: {
    type: "LineString" as const,
    coordinates: continuousCoordinates(stops, geometry),
  },
})

const endpointPin = (kind: "pickup" | "drop") => {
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

const stopPin = (index: number) => {
  const root = document.createElement("div")
  root.className = "ride-stop-pin"
  root.setAttribute("aria-hidden", "true")
  root.innerHTML = `<span class="ride-stop-pin-badge">${index}</span>`
  return root
}

/**
 * Read-only shared-route map matching the planner pin/line language.
 * Camera updates use duration 0 so prefers-reduced-motion stays calm.
 */
export function RideRouteMap({
  stops,
  geometry,
  config,
}: {
  stops: RideStop[]
  geometry?: LngLat[]
  config: MapConfig | null
}) {
  const element = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  const markers = useRef<Marker[]>([])
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading",
  )
  const [attempt, setAttempt] = useState(0)
  const stopsKey = stops
    .map(
      (stop) =>
        `${stop.kind}:${stop.point.lat},${stop.point.lng}:${stop.label}`,
    )
    .join("|")
  const geometryKey = geometry?.map((pair) => pair.join(",")).join(";") ?? ""
  const first = stops[0]
  const last = stops.at(-1)

  useEffect(() => {
    if (!config || !element.current || stops.length < 2) return
    let cancelled = false
    let failed = false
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
        continuousCoordinates(stops, geometry).forEach((pair) =>
          bounds.extend(pair),
        )
        const instance = new Map({
          container: element.current,
          style: mapStyle(config),
          bounds,
          fitBoundsOptions: { padding: 72, maxZoom: 15, duration: 0 },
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
          `Shared ride route with ${stops.length} stops. Drag to move the map. Stop order is listed below.`,
        )

        const nextMarkers: Marker[] = []
        stops.forEach((stop, index) => {
          const isFirst = index === 0
          const isLast = index === stops.length - 1
          const el =
            isFirst || isLast
              ? endpointPin(isFirst ? "pickup" : "drop")
              : stopPin(index + 1)
          nextMarkers.push(
            new Marker({
              element: el,
              anchor: isFirst || isLast ? "bottom" : "center",
            }).setLngLat([stop.point.lng, stop.point.lat]),
          )
        })
        markers.current = nextMarkers

        instance.on("load", () => {
          if (cancelled) return
          const color = getComputedStyle(document.documentElement)
            .getPropertyValue("--color-primary")
            .trim()
          instance.addSource("ride-route", {
            type: "geojson",
            data: lineFeature(stops, geometry),
          })
          instance.addLayer({
            id: "ride-route",
            type: "line",
            source: "ride-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color || "#0f766e", "line-width": 5 },
          })
          markers.current.forEach((marker) => marker.addTo(instance))
          clearTimeout(timeout)
          if (!failed) setStatus("ready")
        })
        instance.on("error", () => {
          if (!cancelled) {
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
    // Remount when stop count changes so marker set stays aligned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, attempt, stops.length])

  useEffect(() => {
    const instance = map.current
    if (!instance || status !== "ready" || stops.length < 2) return
    void import("maplibre-gl").then(({ LngLatBounds, GeoJSONSource }) => {
      const source = instance.getSource("ride-route")
      if (source instanceof GeoJSONSource)
        source.setData(lineFeature(stops, geometry))
      markers.current.forEach((marker, index) => {
        const stop = stops[index]
        if (stop) marker.setLngLat([stop.point.lng, stop.point.lat])
      })
      const bounds = new LngLatBounds()
      continuousCoordinates(stops, geometry).forEach((pair) =>
        bounds.extend(pair),
      )
      instance.fitBounds(bounds, { padding: 72, maxZoom: 15, duration: 0 })
    })
  }, [stopsKey, geometryKey, status, stops, geometry])

  if (!config)
    return (
      <p className="map-fallback">
        The map is unavailable. Stop order stays listed below.
      </p>
    )

  if (stops.length < 2 || !first || !last)
    return (
      <p className="map-fallback">
        Confirm pickup and destination to see the road route.
      </p>
    )

  return (
    <div className="trip-review-map ride-route-map">
      <div
        className="map-frame"
        aria-busy={status === "loading"}
        role="region"
        aria-label="Ride route map"
      >
        <div ref={element} className="location-map" />
        <div className="route-place-chips" aria-hidden="true">
          <div className="route-place-chip" data-kind="drop">
            <span className="route-place-mark" data-kind="drop" />
            <span className="route-place-copy">
              <span className="route-place-title">Destination</span>
              <span className="route-place-label">{last.label}</span>
            </span>
          </div>
          <div className="route-place-chip" data-kind="pickup">
            <span className="route-place-mark" data-kind="pickup" />
            <span className="route-place-copy">
              <span className="route-place-title">Pickup</span>
              <span className="route-place-label">{first.label}</span>
            </span>
          </div>
        </div>
        {status === "loading" && (
          <div className="map-message" role="status">
            Loading map…
          </div>
        )}
      </div>
      {status === "failed" && (
        <Status error>
          The map couldn’t load. Your stop order is unchanged.{" "}
          <Button emphasis="outline" onClick={() => setAttempt((n) => n + 1)}>
            Retry map
          </Button>
        </Status>
      )}
      <p className="sr-only">
        {stops
          .map(
            (stop, index) =>
              `Stop ${index + 1}: ${stop.kind === "PICKUP" ? "Pickup" : "Drop-off"}, ${stop.label}.`,
          )
          .join(" ")}
      </p>
    </div>
  )
}
