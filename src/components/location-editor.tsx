"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { pointSchema, type Point } from "../contracts/schemas";
import { type LocationDraft } from "../contracts/locations";
import type { MapConfig } from "../../map-config.mjs";
import { ApiError } from "../lib/api";
import {
  locate,
  LocationError,
  locationErrorText,
  type Observation,
} from "../lib/location";
import type { RiderSession } from "../lib/use-rider-session";
import { Button, FieldErrorSummary, focusFormErrors, FormField, Status } from "./ui";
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

export type PlaceCaption = { label: string; credits: string[] }

function CoordinateEntry({ disabled, onEdit, onChoose }: {
  disabled: boolean
  onEdit: () => void
  onChoose: (point: Point) => void
}) {
  const [errors, setErrors] = useState<Partial<Record<keyof Point, string>>>({})
  const fields = [
    { name: "lat", label: "Latitude", range: "−90 to 90" },
    { name: "lng", label: "Longitude", range: "−180 to 180" },
  ] as const
  const details = useRef<HTMLDetailsElement>(null)
  return (
    <details ref={details} className="coordinate-entry">
      <summary onClick={onEdit}>Enter coordinates</summary>
      <form onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const decimal = (name: string) => {
          const input = String(form.get(name) ?? "").trim()
          return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(input) ? Number(input) : NaN
        }
        const result = pointSchema.safeParse({ lat: decimal("lat"), lng: decimal("lng") })
        if (!result.success) {
          const next: typeof errors = {}
          for (const { name, label, range } of fields) {
            if (result.error.issues.some(issue => issue.path[0] === name)) {
              next[name] = `Enter ${label.toLowerCase()} from ${range} in decimal degrees.`
            }
          }
          setErrors(next)
          focusFormErrors(event.currentTarget)
          return
        }
        setErrors({})
        onChoose(result.data)
        if (details.current) {
          details.current.open = false
          details.current.querySelector("summary")?.focus()
        }
      }}>
        <FieldErrorSummary fields={fields.map(({ name, label }) => ({
          id: `manual-${name}`, label, error: errors[name],
        }))} />
        {fields.map(({ name, label, range }) => (
          <FormField key={name} id={`manual-${name}`} label={label} hint={range} error={errors[name] ?? ""}>
            <input
              id={`manual-${name}`}
              name={name}
              inputMode="decimal"
              maxLength={24}
              aria-invalid={!!errors[name]}
              aria-describedby={`manual-${name}-help`}
              disabled={disabled}
              onChange={() => {
                if (errors[name]) setErrors(current => ({ ...current, [name]: "" }))
              }}
            />
          </FormField>
        ))}
        <Button type="submit" emphasis="outline" disabled={disabled}>Use coordinates</Button>
      </form>
    </details>
  )
}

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
  session: RiderSession;
  automaticLocationAttempted: RefObject<boolean>;
  /** Camera context for an unset drop — never applied as the drop pin. */
  mapBias?: Point | null;
  /** Rider picked a place. Not called when a saved pin is only displayed. */
  onPlaceChosen?: (caption: PlaceCaption) => void;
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
  const confirmation = useRef<HTMLDivElement>(null);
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
  ) {
    automatic.cancel();
    if (source !== "SEARCH") {
      setSelectedPlace(null);
      setSelectedCredits([]);
    }
    const observedAt =
      observation?.observedAt ?? new Date().toISOString()
    // Provider results are display-only. Keep the rider's own search text.
    searchActive.current = false
    setResults([])
    setSearchCredits([])
    setSearchError("")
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
      landmark: "",
      query: source === "SEARCH" ? current.current.query : "",
    })
    setError("")
  }
  function confirmPlace() {
    const point = current.current.point
    if (!point || locked) return
    if (area !== "inside") return
    const confirmedAt = new Date().toISOString()
    change.current({
      ...current.current,
      point,
      latitude: String(point.lat),
      longitude: String(point.lng),
      confirmedAt,
    })
    setError("")
    onPlaceChosen?.({ label: pinLabel, credits: selectedPlace ? selectedCredits : credits })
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
      choose(place.point, "SEARCH");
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
    selectedPlace?.label ||
    nearby ||
    value.landmark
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
    (value.accuracyM === null || value.accuracyM > 40)
  const pinLabel =
    placeName ||
    (value.point
      ? `${value.point.lat.toFixed(5)}, ${value.point.lng.toFixed(5)}`
      : "")
  const pinLines = placeLines(pinLabel)
  const canConfirm =
    !!value.point &&
    !locked &&
    area === "inside"
  useEffect(() => {
    const bar = confirmation.current
    const main = bar?.closest(".rider-app-main")
    if (!canConfirm || menuOpen || !bar || !main || main.clientHeight < 400 ||
        bar.querySelector("details[open]") || value.source !== "SEARCH") return
    // After choosing a search result, keep the full pin and confirmation within
    // reach, without shifting the map during a drag or a GPS update.
    const overflow = bar.getBoundingClientRect().bottom - main.getBoundingClientRect().bottom
    if (overflow > 0) main.scrollBy({ top: overflow + 8, behavior: "instant" })
  }, [canConfirm, menuOpen, value.source])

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
      <p className="sr-only">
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
          {value.accuracyM === null ? "GPS accuracy is unknown." : `GPS accuracy is about ${Math.ceil(value.accuracyM)} m.`} Check the pin before confirming.
        </p>
      ) : null}

      {reverseMessage ? (
        <p className="field-help">{reverseMessage}</p>
      ) : null}
      <PlaceCredits html={credits} />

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
        <div ref={confirmation} className="location-confirm-bar location-confirm-bar-sticky">
          <div className="location-pin-summary" role="status">
            <p className="location-pin-title">{pinLines.primary}</p>
            {value.source === "MANUAL" && placeName && (
              <p className="location-pin-meta">{value.point.lat}, {value.point.lng}</p>
            )}
            {pinLines.secondary ? (
              <p className="location-pin-meta">{pinLines.secondary}</p>
            ) : null}
          </div>
          <details className="stop-name">
            <summary>{value.landmark || "Add a short name for this stop"}</summary>
            <FormField id="stop-name" label="Stop name (optional)" hint="Use a landmark co-riders can recognise. Leave out private details.">
              <input id="stop-name" maxLength={200} value={value.landmark} disabled={locked} aria-describedby="stop-name-help"
                onChange={event => change.current({ ...current.current, landmark: event.target.value })} />
            </FormField>
          </details>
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
      data-without-map={!config || undefined}
      data-has-pin={!!value.point || undefined}
      className="location-sheet"
    >
      <h2 className="mb-1 text-[1.4rem] max-md:sr-only">
        Choose your {label}
      </h2>

      <div className="location-compose">
        <div className="location-search-region">
          {searchBlock}
          {!value.point && !menuOpen && <p className="field-help stop-hint">
            {kind === "pickup" ? "Choose a meeting point, like a terminal exit." : "Try an airport, station or landmark."}
          </p>}
          <CoordinateEntry disabled={locked} onEdit={automatic.cancel} onChoose={(point) => choose(point, "MANUAL")} />
          {!config && kind === "pickup" && (
            <Button emphasis="outline" disabled={locked} busy={busy === "location" || automatic.pending} onClick={useLocation}>Use current location</Button>
          )}
        </div>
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
