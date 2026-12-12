"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { type Point, type LocationDraft } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { ApiError } from "../lib/api";
import {
  locate,
  LocationError,
  locationErrorText,
  type Observation,
} from "../lib/location";
import type { useRiderSession } from "../lib/use-rider-session";
import { Button, Status } from "./ui";
import { LocationMap } from "./location-map";
import { PlaceCredits } from "./place-credits";
import { useAutomaticPickup } from "../lib/use-automatic-pickup";
import {
  usePlaceSearch,
  type PlaceSearchResult,
} from "../hooks/use-place-search";
import { PlaceSearchCombobox } from "./place-search-combobox";
import { placeLines } from "../lib/place-label";
import { cn } from "@/lib/utils";

export function LocationEditor({
  kind,
  value,
  onChange,
  config,
  session,
  automaticLocationAttempted,
  mapBias = null,
  onPlaceChosen,
}: {
  kind: "pickup" | "drop";
  value: LocationDraft;
  onChange: (next: LocationDraft) => void;
  config: MapConfig | null;
  session: ReturnType<typeof useRiderSession>;
  automaticLocationAttempted: RefObject<boolean>;
  /** Camera context for an unset drop — never applied as the drop pin. */
  mapBias?: Point | null;
  /** Rider picked a place. Not called when a saved pin is only displayed. */
  onPlaceChosen?: () => void;
}) {
  const label = kind === "pickup" ? "pickup" : "destination",
    { api, fail, state } = session,
    disabled = state !== "ready"
  const automatic = useAutomaticPickup({
    enabled: kind === "pickup" && !disabled,
    value,
    attempted: automaticLocationAttempted,
    onChange,
  });
  const [selectedPlace, setSelectedPlace] = useState<PlaceSearchResult | null>(
    null,
  );
  const [selectedCredits, setSelectedCredits] = useState<string[]>([]);
  const [composing, setComposing] = useState(false);
  const [popupWidth, setPopupWidth] = useState<number>();
  const [menuOpen, setMenuOpen] = useState(false);
  const searchActive = useRef(!value.point);
  const {
    results,
    searchCredits,
    searching,
    searchError,
    setSearchAttempt,
    setResults,
    setSearchCredits,
    setSearchError,
  } = usePlaceSearch({
    api,
    fail,
    disabled,
    query: value.query,
    bias: value.point,
    composing,
    searchActive,
  });
  const [busy, setBusy] = useState<"location" | "place" | null>(null);
  const [error, setError] = useState("");
  const [nativeDenied, setNativeDenied] = useState(false);
  const [area, setArea] = useState<
    "checking" | "inside" | "outside" | "unavailable" | null
  >(null);
  const [nearby, setNearby] = useState("");
  const [reverseMessage, setReverseMessage] = useState("");
  const [credits, setCredits] = useState<string[]>([]);
  const [checkAttempt, setCheckAttempt] = useState(0);
  const current = useRef(value);
  const change = useRef(onChange);
  const action = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchGroup = useRef<HTMLDivElement>(null);
  const pointSummary = useRef<HTMLParagraphElement>(null);
  const flight = useRef(false);
  current.current = value;
  change.current = onChange;
  useEffect(() => {
    const group = searchGroup.current;
    if (!group) return;
    const measure = () => setPopupWidth(group.getBoundingClientRect().width),
      observer = new ResizeObserver(measure);
    measure();
    observer.observe(group);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      action.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (disabled) {
      action.current?.abort();
      setBusy(null);
      flight.current = false;
    }
  }, [disabled]);
  const pointKey = value.point ? `${value.point.lat},${value.point.lng}` : "";
  useEffect(() => {
    const point = current.current.point;
    setArea(null);
    setNearby("");
    setCredits([]);
    setReverseMessage("");
    if (!point || disabled) return;
    const controller = new AbortController();
    setArea("checking");
    const timer = setTimeout(() => {
      void api
        .checkLocation(point, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted)
            setArea(response.inServiceArea ? "inside" : "outside");
        })
        .catch((caught) => {
          if (!controller.signal.aborted) {
            fail(caught);
            setArea("unavailable");
          }
        });
      void api
        .reversePlace(point, controller.signal)
        .then((response) => {
          if (controller.signal.aborted) return
          const label = response.results[0]?.label ?? ""
          setNearby(label)
          setCredits(response.attributionHtml)
          setReverseMessage(
            response.results.length
              ? ""
              : "No nearby address found. Your selected pin remains valid.",
          )
          if (label && current.current.source !== "SEARCH") {
            const clipped = label.slice(0, 200)
            const prior = current.current
            const nextQuery = prior.query || clipped
            // Skip no-op patches so reverse geocode cannot dirty-loop autosave.
            if (prior.landmark === clipped && prior.query === nextQuery) return
            change.current({
              ...prior,
              landmark: clipped,
              query: nextQuery,
            })
          }
        })
        .catch((caught) => {
          if (!controller.signal.aborted) {
            fail(caught);
            setReverseMessage(
              "An address couldn’t be loaded. Your selected pin is unchanged.",
            );
          }
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pointKey, checkAttempt, api, fail, disabled]);
  function choose(
    point: Point,
    source: NonNullable<LocationDraft["source"]>,
    observation?: Observation,
    placeLabel?: string,
  ) {
    automatic.cancel();
    if (source !== "SEARCH") {
      setSelectedPlace(null);
      setSelectedCredits([]);
    }
    const observedAt =
      observation?.observedAt ?? new Date().toISOString()
    const named = (placeLabel || "").trim().slice(0, 200)
    // Search keeps the chosen place name. Map/GPS clear the old name so reverse geocode can fill it.
    const landmark =
      named ||
      (source === "SEARCH" ? current.current.landmark.trim().slice(0, 200) : "")
    const query =
      named ||
      (source === "SEARCH"
        ? current.current.query.trim().slice(0, 200)
        : current.current.query.trim().slice(0, 200))
    change.current({
      ...current.current,
      point,
      source,
      latitude: String(point.lat),
      longitude: String(point.lng),
      observedAt,
      accuracyM: observation?.accuracyM ?? null,
      // Selection / drag / GPS only place the pin. Rider confirms explicitly.
      confirmedAt: null,
      landmark,
      query: query || landmark,
    })
    setError("")
  }
  function confirmPlace() {
    const point = current.current.point
    if (!point || locked) return
    if (area === "outside" || area === "unavailable" || area === "checking")
      return
    const confirmedAt = new Date().toISOString()
    change.current({
      ...current.current,
      point,
      latitude: String(point.lat),
      longitude: String(point.lng),
      confirmedAt,
    })
    setError("")
    onPlaceChosen?.()
  }
  function begin(kind: NonNullable<typeof busy>) {
    if (flight.current || disabled) return null;
    automatic.cancel();
    flight.current = true;
    const controller = new AbortController();
    action.current = controller;
    setBusy(kind);
    setError("");
    return controller;
  }
  function finish(controller: AbortController) {
    if (action.current === controller) {
      flight.current = false;
      if (alive.current) setBusy(null);
    }
  }
  async function useLocation() {
    const controller = begin("location");
    if (!controller) return;
    try {
      const observation = await locate(controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      choose(observation.point, observation.source, observation);
      setNativeDenied(false);
    } catch (caught) {
      if (alive.current && !controller.signal.aborted) {
        setError(locationErrorText(caught));
        setNativeDenied(
          caught instanceof LocationError && caught.code === "DENIED",
        );
      }
    } finally {
      finish(controller);
    }
  }
  async function selectPlace(id: string) {
    const controller = begin("place");
    if (!controller) return;
    searchActive.current = false;
    try {
      const place = await api.placeDetails(id, controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      setSelectedCredits(place.attributionHtml);
      choose(place.point, "SEARCH", undefined, place.label);
    } catch (caught) {
      if (alive.current && !controller.signal.aborted) {
        fail(caught);
        setSelectedPlace(null);
        const expired =
          caught instanceof ApiError &&
          (caught.code === "PLACE_SELECTION_EXPIRED" ||
            caught.code === "INVALID_PLACE_SELECTION");
        if (expired) {
          setResults([]);
          setSearchCredits([]);
          searchActive.current = true;
          setSearchAttempt((attempt) => attempt + 1);
        }
        setError(
          expired
            ? "Those suggestions expired. Your pin is unchanged. Open the refreshed suggestions and choose again."
            : "That place couldn’t be loaded. Your pin is unchanged. Choose it again.",
        );
      }
    } finally {
      finish(controller);
    }
  }
  const locked = disabled || !!busy;
  function clearSearch() {
    automatic.cancel();
    setSelectedPlace(null);
    setSelectedCredits([]);
    searchActive.current = false;
    setResults([]);
    setSearchCredits([]);
    setSearchError("");
    change.current({ ...current.current, query: "" });
  }
  const placeName =
    value.landmark ||
    selectedPlace?.label ||
    value.query ||
    (nearby ? nearby : "")
  const locateError =
    error &&
    (busy === null || busy === "location") &&
    (nativeDenied || !value.point)
      ? error
      : ""

  const searchBlock = (
    <PlaceSearchCombobox
      label={label}
      query={value.query}
      locked={locked}
      selectedPlace={selectedPlace}
      setSelectedPlace={setSelectedPlace}
      results={results}
      searching={searching}
      searchError={searchError}
      searchCredits={searchCredits}
      selectedCredits={selectedCredits}
      popupWidth={popupWidth}
      searchGroup={searchGroup}
      searchInput={searchInput}
      onInputChange={(query) => {
        automatic.cancel()
        setSelectedPlace(null)
        setSelectedCredits([])
        searchActive.current = true
        // Keep the default / current pin until the rider picks a new place or moves the map.
        change.current({
          ...current.current,
          query,
        })
      }}
      onSelectPlace={selectPlace}
      onClear={clearSearch}
      onOpenChange={(open) => {
        setMenuOpen(open)
        if (open && !searchActive.current) {
          searchActive.current = true
          if (!results.length) setSearchAttempt((attempt) => attempt + 1)
        }
      }}
      setComposing={setComposing}
      onCompositionStart={automatic.cancel}
    />
  )

  const locatingBusy =
    busy === "location" || automatic.pending || busy === "place"
  const lowAccuracy =
    !!value.point &&
    value.source === "BROWSER" &&
    value.accuracyM !== null &&
    value.accuracyM > 40
  const pinLabel =
    placeName ||
    (value.point
      ? `${value.point.lat.toFixed(5)}, ${value.point.lng.toFixed(5)}`
      : "")
  const pinLines = placeLines(pinLabel)
  const canConfirm =
    !!value.point &&
    !locked &&
    area !== "outside" &&
    area !== "unavailable" &&
    area !== "checking"
  const detailsActive =
    !!value.point ||
    !!locateError ||
    !!searchError ||
    locatingBusy ||
    lowAccuracy ||
    area === "outside" ||
    area === "unavailable" ||
    (!!error && !locateError)

  const detailsBlock = (
    <>
      {/* MapLibre already shows gesture hints; centre pin is the drag affordance. */}
      <p ref={pointSummary} tabIndex={-1} className="sr-only">
        {value.point
          ? pinLabel
          : `Search for a ${label}, use current location, or drag the map under the pin.`}
      </p>

      {locateError ? <Status error>{locateError}</Status> : null}
      {error && !locateError ? <Status error>{error}</Status> : null}
      {searchError ? (
        <div className="grid gap-2">
          <Status error>{searchError}</Status>
          <Button
            emphasis="outline"
            className="!min-h-12"
            disabled={locked}
            onClick={() => {
              searchActive.current = true
              setSearchAttempt((n) => n + 1)
            }}
          >
            Retry search
          </Button>
        </div>
      ) : null}
      {busy === "place" ? <Status>Loading place…</Status> : null}
      {busy === "location" || automatic.pending ? (
        <p className="location-gps-note" role="status">
          Finding your location…
        </p>
      ) : null}

      {lowAccuracy ? (
        <p className="m-0 text-[0.78rem] text-muted">
          Low GPS accuracy (~{Math.ceil(value.accuracyM!)} m). Nudge the map if
          needed.
        </p>
      ) : null}

      {reverseMessage ? (
        <p className="field-help max-md:hidden">{reverseMessage}</p>
      ) : null}
      <div className="max-md:hidden">
        <PlaceCredits html={credits} />
      </div>

      {area === "outside" ? (
        <Status error>Outside the service area. Move the pin.</Status>
      ) : null}
      {area === "unavailable" ? (
        <div className="grid gap-2">
          <Status error>Couldn’t verify the service area.</Status>
          <Button
            emphasis="outline"
            disabled={locked}
            onClick={() => setCheckAttempt((n) => n + 1)}
          >
            Retry check
          </Button>
        </div>
      ) : null}

      {value.point ? (
        <div className="location-confirm-bar location-confirm-bar-sticky">
          <div className="location-pin-summary">
            <p className="location-pin-title">{pinLines.primary}</p>
            {pinLines.secondary ? (
              <p className="location-pin-meta">{pinLines.secondary}</p>
            ) : null}
          </div>
          {area === "checking" ? (
            <p className="location-gps-note" role="status">
              Checking service area…
            </p>
          ) : null}
          <Button
            type="button"
            className="!min-h-12 !w-full !font-medium"
            disabled={!canConfirm}
            onClick={confirmPlace}
          >
            {kind === "pickup" ? "Confirm pickup" : "Confirm destination"}
          </Button>
        </div>
      ) : null}
    </>
  )

  return (
    <div
      data-menu-open={menuOpen || undefined}
      className="location-sheet"
    >
      <h2 className="mb-1 text-[1.4rem] max-md:sr-only">
        Choose your {label}
      </h2>

      <div className="location-compose">
        <div className="location-search-region">{searchBlock}</div>
        <div
          className={cn(
            "location-map-region",
            menuOpen && "location-map-region-dimmed",
          )}
        >
          <div className="location-map-shell">
            <LocationMap
              point={value.point}
              config={config}
              disabled={locked}
              pinKind={kind}
              bias={kind === "drop" ? mapBias : null}
              placeLabel={
                value.point
                  ? placeName ||
                    nearby ||
                    `${value.point.lat.toFixed(5)}, ${value.point.lng.toFixed(5)}`
                  : null
              }
              onChange={(point) => choose(point, "MAP")}
              onInteraction={automatic.cancel}
              onLocate={
                kind === "pickup" ? () => void useLocation() : undefined
              }
              locateBusy={busy === "location" || automatic.pending}
              locateDisabled={
                disabled || (busy !== null && busy !== "location")
              }
            />
          </div>
        </div>
        <div
          className={cn(
            "location-details-region",
            !detailsActive && "location-details-region-idle",
          )}
        >
          {detailsBlock}
        </div>
      </div>
    </div>
  )
}
