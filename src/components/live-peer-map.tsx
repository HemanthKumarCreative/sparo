"use client";
import "maplibre-gl/dist/maplibre-gl.css"
import { useEffect, useRef } from "react";
import type { Map as LibreMap, Marker } from "maplibre-gl";
import type { LocationPeer } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { mapStyle } from "../lib/map-style";
import { MapCredits } from "./map-credits";

export function LivePeerMap({
  peers,
  labels,
  config,
}: {
  peers: LocationPeer[];
  labels: Record<string, string>;
  config: MapConfig | null;
}) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const peersRef = useRef(peers);
  const labelsRef = useRef(labels);
  peersRef.current = peers;
  labelsRef.current = labels;

  useEffect(() => {
    if (!config || !element.current || peers.length === 0) return;
    let stopped = false;
    let map: LibreMap | null = null;
    const place = async (instance: LibreMap) => {
      const maplibre = await import("maplibre-gl");
      if (stopped) return;
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      const bounds = new maplibre.LngLatBounds();
      for (const peer of peersRef.current) {
        bounds.extend([peer.point.lng, peer.point.lat]);
        const label = document.createElement("span");
        label.textContent = labelsRef.current[peer.riderId] ?? "Co-rider";
        label.className =
          "rounded-full bg-[var(--color-primary)] px-2 py-1 text-xs font-semibold text-white shadow-sm";
        markers.current.push(
          new maplibre.Marker({ element: label })
            .setLngLat([peer.point.lng, peer.point.lat])
            .addTo(instance),
        );
      }
      if (!bounds.isEmpty()) {
        instance.fitBounds(bounds, {
          padding: 48,
          maxZoom: 15,
          duration: 0,
        });
      }
    };
    void import("maplibre-gl").then(({ Map, setWorkerUrl, getVersion }) => {
      if (stopped || !element.current) return;
      setWorkerUrl(`/vendor/maplibre-worker-${getVersion()}.mjs`);
      const first = peersRef.current[0];
      map = new Map({
        container: element.current,
        style: mapStyle(config),
        center: first ? [first.point.lng, first.point.lat] : [0, 20],
        zoom: first ? 13 : 1,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        cooperativeGestures: true,
        renderWorldCopies: true,
      });
      map.touchZoomRotate.disableRotation();
      map
        .getCanvas()
        .setAttribute(
          "aria-label",
          "Shared positions map. These are the last positions co-riders chose to share, not a cab's live GPS.",
        );
      mapRef.current = map;
      map.on("load", () => {
        if (!stopped && map) void place(map);
      });
    });
    return () => {
      stopped = true;
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      map?.remove();
      mapRef.current = null;
    };
  }, [config, peers.length === 0]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.loaded()) return;
    void import("maplibre-gl").then(({ Marker, LngLatBounds }) => {
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      const bounds = new LngLatBounds();
      for (const peer of peers) {
        bounds.extend([peer.point.lng, peer.point.lat]);
        const label = document.createElement("span");
        label.textContent = labels[peer.riderId] ?? "Co-rider";
        label.className =
          "rounded-full bg-[var(--color-primary)] px-2 py-1 text-xs font-semibold text-white shadow-sm";
        markers.current.push(
          new Marker({ element: label })
            .setLngLat([peer.point.lng, peer.point.lat])
            .addTo(map),
        );
      }
      if (!bounds.isEmpty())
        map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
    });
  }, [peers, labels]);

  if (!config || peers.length === 0) return null;
  return (
    <div className="mt-4 grid gap-2">
      <div
        ref={element}
        className="h-64 w-full overflow-hidden rounded-xl"
        role="region"
        aria-label="Shared positions map"
      />
      <MapCredits config={config} />
    </div>
  );
}
