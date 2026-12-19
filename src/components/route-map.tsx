"use client";
import "maplibre-gl/dist/maplibre-gl.css"
import { useEffect, useRef, useState } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import type { RoutePreview } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { mapStyle } from "../lib/map-style";
import { MapCredits } from "./map-credits";
import { routeDisplay } from "../lib/route-display";
import { Button, Status } from "./ui";

export function RouteMap({
  route,
  config,
}: {
  route: RoutePreview["route"];
  config: MapConfig | null;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<LibreMap | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading"),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!config) return;
    let stopped = false,
      failed = false;
    setState("loading");
    const timeout = setTimeout(() => {
      if (!stopped) {
        failed = true;
        setState("failed");
      }
    }, 12000);
    void import("maplibre-gl")
      .then(({ Map, LngLatBounds, setWorkerUrl, getVersion }) => {
        if (stopped || !element.current) return;
        setWorkerUrl(`/vendor/maplibre-worker-${getVersion()}.mjs`);
        const bounds = new LngLatBounds(),
          display = routeDisplay(route, {
            pickup: route.waypoints[0]?.requested,
            drop: route.waypoints[1]?.requested,
          });
        display.geometry.forEach((point) => bounds.extend(point));
        display.waypoints.forEach((point) => {
          bounds.extend(point.requested);
          bounds.extend(point.snapped);
        });
        const instance = new Map({
          container: element.current,
          style: mapStyle(config),
          bounds,
          fitBoundsOptions: { padding: 40, maxZoom: 16, duration: 0 },
          minZoom: 0,
          maxZoom: 19,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: true,
          renderWorldCopies: true,
        });
        map.current = instance;
        instance.touchZoomRotate.disableRotation();
        instance
          .getCanvas()
          .setAttribute(
            "aria-label",
            "Driving route preview. Arrow keys pan; plus and minus zoom. The route details and both points are listed below.",
          );
        instance.on("load", () => {
          if (stopped) return;
          const styles = getComputedStyle(document.documentElement),
            color = (name: string) =>
              styles.getPropertyValue(`--color-${name}`).trim();
          instance.addSource("journey", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: display.geometry },
            },
          });
          instance.addLayer({
            id: "journey",
            type: "line",
            source: "journey",
            paint: { "line-color": color("primary"), "line-width": 5 },
          });
          for (const [index, p] of display.waypoints.entries()) {
            instance.addSource(`offset-${index}`, {
              type: "geojson",
              data: {
                type: "Feature",
                properties: {},
                geometry: {
                  type: "LineString",
                  coordinates: [p.requested, p.snapped],
                },
              },
            });
            instance.addLayer({
              id: `offset-${index}`,
              type: "line",
              source: `offset-${index}`,
              paint: {
                "line-color": color("ink"),
                "line-width": 2,
                "line-dasharray": [2, 2],
              },
            });
            for (const kind of ["requested", "snapped"] as const) {
              instance.addSource(`${kind}-${index}`, {
                type: "geojson",
                data: {
                  type: "Feature",
                  properties: {},
                  geometry: {
                    type: "Point",
                    coordinates: p[kind],
                  },
                },
              });
              instance.addLayer({
                id: `${kind}-${index}`,
                type: "circle",
                source: `${kind}-${index}`,
                paint: {
                  "circle-radius": kind === "requested" ? 8 : 4,
                  "circle-color":
                    kind === "requested" ? color("surface") : color("primary"),
                  "circle-stroke-color": color("ink"),
                  "circle-stroke-width": 2,
                },
              });
            }
          }
          clearTimeout(timeout);
          if (!failed) setState("ready");
        });
        instance.on("error", () => {
          if (!stopped) {
            failed = true;
            clearTimeout(timeout);
            setState("failed");
          }
        });
      })
      .catch(() => {
        if (!stopped) {
          clearTimeout(timeout);
          setState("failed");
        }
      });
    return () => {
      stopped = true;
      clearTimeout(timeout);
      map.current?.remove();
      map.current = null;
    };
  }, [route, config, attempt]);
  if (!config)
    return (
      <p className="map-fallback">
        The map is unavailable. Route estimates and road-point coordinates are
        listed below.
      </p>
    );
  return (
    <div className="map-section">
      <div className="map-frame" aria-busy={state === "loading"}>
        <div className="location-map" ref={element} />
        {state === "loading" && (
          <div className="map-message" role="status">
            Loading route map…
          </div>
        )}
      </div>
      <p className="field-help">
        Line: estimated driving route. Hollow circles: your pins. Small filled
        circles: road points. Dotted connectors show a distance, not a walking
        route.
      </p>
      <MapCredits config={config} />
      {state === "failed" && (
        <>
          <Status error>
            The route map couldn’t load. Your route details remain below.
          </Status>
          <Button
            type="button"
            emphasis="outline"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry route map
          </Button>
        </>
      )}
    </div>
  );
}
