"use client";
import { MapSkeleton } from "./ui/skeleton"
import "maplibre-gl/dist/maplibre-gl.css"
import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import type { Point } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { Button } from "./ui";
import { Icon } from "./workspace-ui";
import { mapStyle } from "../lib/map-style";
import { graphicsFailureMessage, watchMapLoad, type MapLoadStatus } from "../lib/map-load";
import { CityOverview, mapLabel } from "./city-overview"
import { cn } from "@/lib/utils";
import { DEMO_CURRENT_LOCATION, isDemoMode } from "../lib/demo/mode";
import { cityCentre, hasCityOverview } from "../lib/map-overview";
const streetZoom = 16;
const overviewZoom = 12;
const emptyCamera = (
  pinKind: "pickup" | "drop",
  bias: Point | null | undefined,
) => {
  if (bias) return { center: bias, zoom: overviewZoom };
  // Pickup-only: demo GPS so the map opens on the assumed current location.
  if (pinKind === "pickup" && isDemoMode())
    return { center: { ...DEMO_CURRENT_LOCATION.point }, zoom: streetZoom };
  return { center: cityCentre, zoom: 11 };
};
export function LocationMap({
  point,
  config,
  disabled,
  onChange,
  onInteraction,
  onLocate,
  locateBusy = false,
  locateDisabled = false,
  pinKind = "pickup",
  placeLabel = null,
  bias = null,
}: {
  point: Point | null;
  config: MapConfig | null;
  disabled: boolean;
  onChange: (point: Point) => void;
  onInteraction: () => void;
  onLocate?: () => void;
  locateBusy?: boolean;
  locateDisabled?: boolean;
  pinKind?: "pickup" | "drop";
  /** Resolved address shown as Rapido-style chip over the map. */
  placeLabel?: string | null;
  /** Camera hint when unset (e.g. pickup for empty drop) — never auto-selects. */
  bias?: Point | null;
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
  const unset = !point;
  const camera = emptyCamera(pinKind, bias);
  const [status, setStatus] = useState<MapLoadStatus>("loading"),
    [attempt, setAttempt] = useState(0);
  const [graphicsFailed, setGraphicsFailed] = useState(false);
  const failed = status === "failed";
  const [overview, setOverview] = useState(() =>
    !point && !bias && pinKind === "drop" &&
    hasCityOverview(config)
  );
  const [moving, setMoving] = useState(false);
  const [requested, setRequested] = useState(false);
  const requestMap = useCallback(() => setRequested(true), []);
  const zoomBy = useRef<((amount: number) => void) | null>(null);
  const showOverview = overview && !point && !bias && status !== "failed";
  const interactive = requested || !showOverview;
  useEffect(() => {
    const frame = element.current;
    if (!showOverview || !frame) return;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width > 488 || contentRect.height > 512) setOverview(false);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [showOverview]);
  useEffect(() => {
    if (!interactive || !config || !element.current) return;
    let cancelled = false;
    setGraphicsFailed(false);
    const load = watchMapLoad({
      onStatus: setStatus,
      onGraphicsFailure: () => setGraphicsFailed(true),
      retry: () => setAttempt((n) => n + 1),
      attempt,
    });
    void import("maplibre-gl")
      .then(({ Map, setWorkerUrl, getVersion }) => {
        if (cancelled || !element.current) return;
        const start = current.current ?? camera.center;
        const startZoom = current.current ? streetZoom : camera.zoom;
        setWorkerUrl(`/vendor/maplibre-worker-${getVersion()}.mjs`);
        const instance = new Map({
          container: element.current,
          center: [start.lng, start.lat],
          zoom: startZoom,
          minZoom: 0,
          maxZoom: 19,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          // One-finger pan like ride apps; zoom buttons + keyboard remain as
          // non-drag alternatives (WCAG dragging movements).
          cooperativeGestures: false,
          renderWorldCopies: true,
          style: mapStyle(config),
        });
        map.current = instance;
        instance.touchZoomRotate.disableRotation();
        instance
          .getCanvas()
          .setAttribute(
            "aria-label",
            mapLabel,
          );
        load.attach(instance);
        let userMovement = false;
        instance.on("movestart", (event) => {
          userMovement = !!event.originalEvent && !syncing.current;
          if (userMovement && !cancelled) setMoving(true);
        });
        instance.on("moveend", (event) => {
          const intentional = userMovement || !!event.originalEvent;
          userMovement = false;
          if (!cancelled) setMoving(false);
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
      .catch(load.fail);
    return () => {
      cancelled = true;
      load.stop();
      map.current?.remove();
      map.current = null;
    };
  }, [config, attempt, interactive]);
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
      zoom: Math.max(streetZoom, instance.getZoom()),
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
  useEffect(() => {
    const frame = element.current?.parentElement;
    const instance = map.current;
    if (!frame || !instance || status !== "ready") return;
    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(frame);
    instance.resize();
    return () => observer.disconnect();
  }, [status]);
  if (!config)
    return (
      <p className="map-fallback">
        The map is unavailable. Search for a place.
      </p>
    );
  return (
    <div
      className="map-section"
      data-failed={failed || undefined}
      onPointerDownCapture={onInteraction}
      onKeyDownCapture={onInteraction}
      onWheelCapture={onInteraction}
    >
      <div
        className={cn("map-frame", placeLabel && "map-frame-with-chip")}
        aria-busy={status === "loading" && !showOverview}
      >
        <div ref={element} className="location-map" inert={showOverview} />
        {showOverview && (
          <CityOverview disabled={disabled} start={requestMap} ready={status === "ready"}
            map={map} zoomBy={zoomBy} onPan={onChange} onHandoff={() => setOverview(false)} />
        )}
        <div
          className="centre-pin"
          data-kind={pinKind}
          data-unset={unset || undefined}
          data-moving={moving || undefined}
          aria-hidden="true"
        >
          <span className="centre-pin-label">
            {moving
              ? "Move the pin"
              : pinKind === "pickup"
                ? "Pickup point"
                : unset
                  ? "Set destination"
                  : "Destination"}
          </span>
          <span className="centre-pin-stem" />
          <span className="centre-pin-head">
            <span className="centre-pin-dot" />
          </span>
        </div>
        {placeLabel ? (
          <div
            className="map-place-chip"
            data-kind={pinKind}
            role="status"
          >
            <span className="map-place-chip-mark" aria-hidden="true" />
            <p className="map-place-chip-text">{placeLabel}</p>
          </div>
        ) : null}
        {!failed && <div className="map-controls map-controls-zoom" aria-label="Zoom">
          <Button
            emphasis="outline"
            className="map-control-btn"
            disabled={disabled || (!showOverview && status !== "ready")}
            onClick={() => showOverview ? zoomBy.current?.(1) : map.current?.zoomIn({ duration: 0 })}
            aria-label="Zoom in"
          >
            <Icon name="plus" size="md" />
          </Button>
          <Button
            emphasis="outline"
            className="map-control-btn"
            disabled={disabled || (!showOverview && status !== "ready")}
            onClick={() => showOverview ? zoomBy.current?.(-1) : map.current?.zoomOut({ duration: 0 })}
            aria-label="Zoom out"
          >
            <Icon name="minus" size="md" />
          </Button>
        </div>}
        {!failed && <div className="map-controls map-controls-actions" aria-label="Map actions">
          {onLocate ? (
            <Button
              emphasis="outline"
              intent="neutral"
              className={cn(
                "map-control-btn map-control-locate",
                locateBusy && "map-control-busy",
              )}
              disabled={disabled || locateDisabled || locateBusy}
              busy={locateBusy}
              aria-label="Use current location"
              onClick={() => onLocate()}
            >
              <Icon name="locate" size="md" />
            </Button>
          ) : null}
          <Button
            emphasis="outline"
            className="map-control-btn map-control-centre"
            aria-label="Use map centre"
            disabled={disabled || (!showOverview && status !== "ready")}
            onClick={() => {
              const at = showOverview ? cityCentre : map.current?.getCenter().wrap()
              if (at)
                onChange({
                  lat: Number(at.lat.toFixed(6)),
                  lng: Number(at.lng.toFixed(6)),
                })
            }}
          >
            <Icon name="pin" size="md" />
          </Button>
        </div>}
        {!showOverview && status === "loading" && (
          <MapSkeleton label="Loading map. Place search is available." />
        )}
      </div>
      {failed ? (
        <div className="map-failure">
          <div className="map-failure-copy" role="alert">
            <p className="map-failure-title">Map unavailable</p>
            <p>
              {graphicsFailed
                ? graphicsFailureMessage
                : "The map couldn’t load."}{" "}
              {point
                ? "Your selected pin is unchanged."
                : "You can still search for a place."}
            </p>
          </div>
          <div className="map-failure-actions">
            {onLocate && (
              <Button
                type="button"
                emphasis="outline"
                intent="neutral"
                disabled={disabled || locateDisabled || locateBusy}
                busy={locateBusy}
                onClick={() => onLocate()}
              >
                Use current location
              </Button>
            )}
            <Button type="button" emphasis="outline" onClick={() => setAttempt((n) => n + 1)}>
              Retry map
            </Button>
          </div>
        </div>
      ) : (
        <p className="field-help max-md:hidden">
          Drag the map under the pin with one finger, or use zoom and arrow keys.
        </p>
      )}
    </div>
  );
}
