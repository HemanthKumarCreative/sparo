"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import type { Point } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { Button, Status } from "./ui";
import { mapStyle } from "../lib/map-style";
import { MapCredits } from "./map-credits";
const initial: Point = { lat: 20, lng: 0 };
export function LocationMap({
  point,
  config,
  disabled,
  onChange,
  onInteraction,
}: {
  point: Point | null;
  config: MapConfig | null;
  disabled: boolean;
  onChange: (point: Point) => void;
  onInteraction: () => void;
}) {
  const element = useRef<HTMLDivElement>(null),
    map = useRef<LibreMap | null>(null),
    change = useRef(onChange),
    current = useRef(point),
    blocked = useRef(disabled),
    syncing = useRef(false);
  change.current = onChange;
  current.current = point;
  blocked.current = disabled;
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
      "loading",
    ),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!config || !element.current) return;
    let cancelled = false,
      failed = false;
    setStatus("loading");
    const timeout = setTimeout(() => {
      if (!cancelled) {
        failed = true;
        setStatus("failed");
      }
    }, 12000);
    void import("maplibre-gl")
      .then(({ Map, setWorkerUrl, getVersion }) => {
        if (cancelled || !element.current) return;
        const center = current.current ?? initial;
        setWorkerUrl(`/vendor/maplibre-worker-${getVersion()}.mjs`);
        const instance = new Map({
          container: element.current,
          center: [center.lng, center.lat],
          zoom: current.current ? 16 : 1,
          minZoom: 0,
          maxZoom: 19,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          cooperativeGestures: true,
          renderWorldCopies: true,
          style: mapStyle(config),
        });
        map.current = instance;
        instance.touchZoomRotate.disableRotation();
        instance
          .getCanvas()
          .setAttribute(
            "aria-label",
            "Location map. Use arrow keys to move the pin; plus and minus to zoom. Coordinates below offer another way to choose.",
          );
        instance.on("load", () => {
          if (!cancelled) {
            clearTimeout(timeout);
            if (!failed) setStatus("ready");
          }
        });
        instance.on("error", () => {
          if (!cancelled) {
            failed = true;
            clearTimeout(timeout);
            setStatus("failed");
          }
        });
        let userMovement = false;
        instance.on("movestart", (event) => {
          userMovement = !!event.originalEvent && !syncing.current;
        });
        instance.on("moveend", (event) => {
          const intentional = userMovement || !!event.originalEvent;
          userMovement = false;
          // Resize, initial loading and camera synchronization also emit
          // moveend. Only a rider gesture may choose a different pickup.
          if (!intentional || syncing.current || blocked.current || cancelled)
            return;
          const at = instance.getCenter().wrap();
          if (
            current.current &&
            Math.abs(at.lat - current.current.lat) +
              Math.abs(at.lng - current.current.lng) <
              0.000001
          )
            return;
          change.current({
            lat: Number(at.lat.toFixed(6)),
            lng: Number(at.lng.toFixed(6)),
          });
        });
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      map.current?.remove();
      map.current = null;
    };
  }, [config, attempt]);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !point) return;
    const center = instance.getCenter().wrap();
    if (
      Math.abs(center.lat - point.lat) + Math.abs(center.lng - point.lng) <
      0.000001
    )
      return;
    syncing.current = true;
    instance.jumpTo({
      center: [point.lng, point.lat],
      zoom: Math.max(15, instance.getZoom()),
    });
    syncing.current = false;
  }, [point]);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    for (const handler of [
      instance.dragPan,
      instance.keyboard,
      instance.scrollZoom,
      instance.doubleClickZoom,
      instance.touchZoomRotate,
    ]) {
      if (disabled || status === "failed") handler.disable();
      else handler.enable();
    }
  }, [disabled, status]);
  if (!config)
    return (
      <p className="map-fallback">
        The map is unavailable. Use place search or enter latitude and longitude
        to choose your pin.
      </p>
    );
  return (
    <div
      className="map-section"
      onPointerDownCapture={onInteraction}
      onKeyDownCapture={onInteraction}
      onWheelCapture={onInteraction}
    >
      <div className="map-frame" aria-busy={status === "loading"}>
        <div ref={element} className="location-map" />
        <span className="centre-pin" aria-hidden="true">
          +
        </span>
        {status === "loading" && (
          <div className="map-message" role="status">
            Loading map…
          </div>
        )}
      </div>
      <div className="map-controls" aria-label="Map controls">
        <Button
          emphasis="outline"
          disabled={disabled || status !== "ready"}
          onClick={() => map.current?.zoomIn({ duration: 0 })}
          aria-label="Zoom in"
        >
          +
        </Button>
        <Button
          emphasis="outline"
          disabled={disabled || status !== "ready"}
          onClick={() => map.current?.zoomOut({ duration: 0 })}
          aria-label="Zoom out"
        >
          −
        </Button>
        <Button
          emphasis="outline"
          disabled={disabled || status !== "ready"}
          onClick={() => {
            const at = map.current?.getCenter().wrap();
            if (at)
              onChange({
                lat: Number(at.lat.toFixed(6)),
                lng: Number(at.lng.toFixed(6)),
              });
          }}
        >
          Use map centre
        </Button>
      </div>
      <p className="field-help">
        Move the map beneath the pin. Use two fingers on touch screens.
      </p>
      <MapCredits config={config} />
      {status === "failed" && (
        <>
          <Status error>
            The map couldn’t load. Your selected coordinates are unchanged.
            Search or enter coordinates below.
          </Status>
          <Button emphasis="outline" onClick={() => setAttempt((n) => n + 1)}>
            Retry map
          </Button>
        </>
      )}
    </div>
  );
}
