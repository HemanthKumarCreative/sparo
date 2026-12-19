"use client";
import "maplibre-gl/dist/maplibre-gl.css"
import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import type { Point } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { Button, Status } from "./ui";
import { Icon } from "./workspace-ui";
import { mapStyle } from "../lib/map-style";
import { CityOverview, mapLabel } from "./city-overview"
import { MapCredits } from "./map-credits";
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
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
      "loading",
    ),
    [attempt, setAttempt] = useState(0);
  const [overview, setOverview] = useState(() =>
    !point && !bias && pinKind === "drop" &&
    hasCityOverview(config)
  );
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
    let cancelled = false,
      failed = false,
      loaded = false;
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
        instance.on("load", () => {
          if (!cancelled) {
            loaded = true;
            clearTimeout(timeout);
            if (!failed) setStatus("ready");
          }
        });
        instance.on("error", () => {
          // A tile or sprite can fail after the map has loaded. Keep the
          // remaining map usable and retain its attribution in that case.
          if (!cancelled && !loaded) {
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
        The map is unavailable. Search for a place or enter coordinates.
      </p>
    );
  return (
    <div
      className="map-section"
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
          aria-hidden="true"
        >
          <span className="centre-pin-label">
            {pinKind === "pickup"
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
        <div className="map-controls map-controls-zoom" aria-label="Zoom">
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
        </div>
        <div className="map-controls map-controls-actions" aria-label="Map actions">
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
            Use map centre
          </Button>
        </div>
        {!showOverview && status === "loading" && (
          <div className="map-message" role="status">
            Loading map. Place search is available.
          </div>
        )}
        {status === "failed" && <div className="map-message">Map unavailable</div>}
        <div className="map-attribution"><MapCredits config={config} /></div>
      </div>
      <p className="field-help max-md:hidden">
        Drag the map under the pin with one finger, or use zoom and arrow keys.
      </p>
      {status === "failed" && (
        <>
          <Status error>
            The map couldn’t load. Your selected pin is unchanged. Search for a
            place instead.
          </Status>
          <Button emphasis="outline" onClick={() => setAttempt((n) => n + 1)}>
            Retry map
          </Button>
        </>
      )}
    </div>
  );
}
