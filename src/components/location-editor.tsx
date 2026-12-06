"use client";
import { Disclosure, Icon } from "./workspace-ui";
import { useEffect, useRef, useState, type RefObject } from "react";
import { pointSchema, type Point, type LocationDraft } from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { ApiError } from "../lib/api";
import {
  locate,
  LocationError,
  locationErrorText,
  type Observation,
} from "../lib/location";
import type { useRiderSession } from "../lib/use-rider-session";
import { Button, FormField, Status } from "./ui";
import { LocationMap } from "./location-map";
import { PlaceCredits } from "./place-credits";
import { useAutomaticPickup } from "../lib/use-automatic-pickup";
import { deviceTimeZone, localTimestamp } from "../lib/time-zone";
import {
  usePlaceSearch,
  type PlaceSearchResult,
} from "../hooks/use-place-search";
import { PlaceSearchCombobox } from "./place-search-combobox";
import { cn } from "@/lib/utils";

export function LocationEditor({
  kind,
  value,
  onChange,
  onConfirmed,
  config,
  session,
  automaticLocationAttempted,
}: {
  kind: "pickup" | "drop";
  value: LocationDraft;
  onChange: (next: LocationDraft) => void;
  onConfirmed: () => void;
  config: MapConfig | null;
  session: ReturnType<typeof useRiderSession>;
  automaticLocationAttempted: RefObject<boolean>;
}) {
  const label = kind === "pickup" ? "pickup" : "destination",
    { api, fail, state } = session,
    disabled = state !== "ready";
  const [observationZone] = useState(deviceTimeZone);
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
  const [busy, setBusy] = useState<"location" | "place" | "confirm" | null>(
    null,
  );
  const [error, setError] = useState("");
  const [confirmHint, setConfirmHint] = useState("");
  const [coordinateError, setCoordinateError] = useState("");
  const [nativeDenied, setNativeDenied] = useState(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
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
  const coordinate = useRef<HTMLInputElement>(null);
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
          if (!controller.signal.aborted) {
            setNearby(response.results[0]?.label ?? "");
            setCredits(response.attributionHtml);
            setReverseMessage(
              response.results.length
                ? ""
                : "No nearby address found. Your selected coordinates remain valid for review.",
            );
          }
        })
        .catch((caught) => {
          if (!controller.signal.aborted) {
            fail(caught);
            setReverseMessage(
              "An address couldn’t be loaded. Check the coordinates and add your own landmark.",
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
    change.current({
      ...current.current,
      point,
      source,
      latitude: String(point.lat),
      longitude: String(point.lng),
      observedAt: observation?.observedAt ?? new Date().toISOString(),
      accuracyM: observation?.accuracyM ?? null,
      confirmedAt: null,
    });
    setCoordinateError("");
    setError("");
    setConfirmHint(
      source === "BROWSER"
        ? `Current location filled your ${label}. Check the pin, then confirm — CoStride never confirms for you.`
        : `Pin selected for your ${label}. Review it, then confirm to continue.`,
    );
    requestAnimationFrame(() => confirmButton.current?.focus());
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
            : "That place couldn’t be loaded. Your pin is unchanged. Choose it again or enter coordinates.",
        );
      }
    } finally {
      finish(controller);
    }
  }
  function manual() {
    automatic.cancel();
    const lat = value.latitude.trim(),
      lng = value.longitude.trim(),
      number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
    const parsed = pointSchema.safeParse({
      lat: Number(lat),
      lng: Number(lng),
    });
    if (!number.test(lat) || !number.test(lng) || !parsed.success) {
      setCoordinateError(
        "Enter a latitude from −90 to 90 and longitude from −180 to 180.",
      );
      coordinate.current?.focus();
      return;
    }
    choose(parsed.data, "MANUAL");
  }
  async function confirm() {
    if (!value.point) {
      setError("Choose a pin before confirming.");
      coordinate.current?.focus();
      return;
    }
    if (
      Number(value.latitude) !== value.point.lat ||
      Number(value.longitude) !== value.point.lng ||
      !value.latitude.trim() ||
      !value.longitude.trim()
    ) {
      setCoordinateError(
        "Apply the edited coordinates before confirming this pin.",
      );
      coordinate.current?.focus();
      return;
    }
    if (area === "outside") {
      setError(
        "This pin is outside the service area. Choose another location before confirming.",
      );
      return;
    }
    const controller = begin("confirm");
    if (!controller) return;
    try {
      const result = await api.checkLocation(value.point, controller.signal);
      if (!alive.current || controller.signal.aborted) return;
      if (!result.inServiceArea) {
        setArea("outside");
        setError(
          "This pin is outside the service area. Choose another location before confirming.",
        );
        return;
      }
      setConfirmHint("");
      change.current({
        ...current.current,
        confirmedAt: new Date().toISOString(),
      });
      onConfirmed();
    } catch (caught) {
      if (alive.current && !controller.signal.aborted) {
        fail(caught);
        setError(
          "The service area couldn’t be checked. Your pin is saved as a draft. Retry before confirming.",
        );
      }
    } finally {
      finish(controller);
    }
  }
  function clearConfirmation() {
    automatic.cancel();
    setConfirmHint(`Edit your ${label} pin, then confirm again to continue.`);
    change.current({ ...current.current, confirmedAt: null });
  }
  const pendingConfirm = !!value.point && !value.confirmedAt;
  const canConfirm =
    !!value.point &&
    !disabled &&
    area !== "outside" &&
    (busy === null || busy === "confirm");
  useEffect(() => {
    if (!pendingConfirm) return;
    if (value.source !== "BROWSER") return;
    requestAnimationFrame(() => confirmButton.current?.focus());
  }, [pendingConfirm, value.source, pointKey]);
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
  return (
    <div data-menu-open={menuOpen || undefined} className="location-sheet">
      <h2 className="mb-1 text-[1.4rem] max-md:mb-0.5 max-md:text-[1.15rem]">
        Choose your {label}
      </h2>
      <p className="field-help max-md:mb-3 max-md:min-h-0">
        Search an address or move the map to choose a safe meeting point.
      </p>
      <div className="mt-6 grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-x-8 max-[1199px]:mt-4 max-[1199px]:grid-cols-1 max-md:mt-0">
        <div className="col-start-1 row-start-1 max-[1199px]:col-auto max-[1199px]:row-auto max-md:contents">
          <div className="max-md:order-1">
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
                automatic.cancel();
                setSelectedPlace(null);
                setSelectedCredits([]);
                searchActive.current = true;
                change.current({ ...current.current, query, confirmedAt: null });
              }}
              onSelectPlace={selectPlace}
              onClear={clearSearch}
              onOpenChange={(open) => {
                setMenuOpen(open);
                if (open && !searchActive.current) {
                  searchActive.current = true;
                  if (!results.length)
                    setSearchAttempt((attempt) => attempt + 1);
                }
              }}
              setComposing={setComposing}
              onCompositionStart={automatic.cancel}
            />
            {searchError && (
              <>
                <Status error>{searchError}</Status>
                <Button
                  emphasis="outline"
                  disabled={locked}
                  onClick={() => {
                    searchActive.current = true;
                    setSearchAttempt((n) => n + 1);
                  }}
                >
                  Retry place search
                </Button>
              </>
            )}
          </div>
          <div
            className={cn(
              "mt-3 mb-2 flex flex-wrap gap-2.5 max-md:order-3 [&_.button]:!w-full",
              menuOpen && "max-md:hidden",
            )}
          >
            <Button
              emphasis="outline"
              busy={busy === "location"}
              disabled={disabled || (busy !== null && busy !== "location")}
              onClick={() => void useLocation()}
            >
              <Icon name="pin" /> Use current location
            </Button>
            {nativeDenied && (
              <Button
                emphasis="ghost"
                disabled={locked}
                onClick={() => void useLocation()}
              >
                Try browser location
              </Button>
            )}
          </div>
          {busy === "place" && <Status>Loading selected place…</Status>}
        </div>
        <div
          className={cn(
            "col-start-2 row-span-2 row-start-1 min-w-0 max-[1199px]:col-auto max-[1199px]:row-auto max-[1199px]:row-span-1 max-[1199px]:my-4 max-md:order-4",
            menuOpen && "max-md:hidden",
          )}
        >
          <LocationMap
            point={value.point}
            config={config}
            disabled={locked}
            onChange={(point) => choose(point, "MAP")}
            onInteraction={automatic.cancel}
          />
        </div>
        <div className="col-start-1 row-start-2 min-w-0 max-[1199px]:col-auto max-[1199px]:row-auto max-md:order-2">
          {/* Cancelling GPS on pointer-down must not move the map or its controls. */}
          {(automatic.pending || (automatic.message && !value.point)) && (
            <Status>
              {automatic.pending
                ? "Finding your current location… You can still search or enter coordinates."
                : automatic.message}
            </Status>
          )}
          <p
            ref={pointSummary}
            tabIndex={-1}
            className="my-2 break-words text-[0.8rem] font-medium text-[var(--color-muted)]"
          >
            {value.point
              ? `Selected pin: ${value.point.lat.toFixed(6)}, ${value.point.lng.toFixed(6)}`
              : "No pin selected yet."}
          </p>
          {value.point && (
            <>
              {value.source === "BROWSER" ? (
                <p className="border-l-[3px] border-[var(--color-primary)] bg-[var(--color-background)] px-3 py-2 text-[0.88rem]">
                  {value.accuracyM === null
                    ? "Location accuracy is unknown. Check the pin carefully."
                    : value.accuracyM > 40
                      ? `Low accuracy: approximately ${Math.ceil(value.accuracyM)} metres. Adjust the pin to a safe pickup or drop-off point.`
                      : `Device accuracy: approximately ${Math.ceil(value.accuracyM)} metres. Check the pin before confirming.`}
                  <br />
                  Observed {localTimestamp(value.observedAt!, observationZone)}.
                  This is not live tracking.
                </p>
              ) : (
                <p className="field-help">
                  Chosen manually or from search. Device accuracy does not
                  apply.
                </p>
              )}
              {nearby && (
                <p className="break-words text-[0.85rem]">
                  <strong>Nearby address</strong>
                  <br />
                  {nearby}
                </p>
              )}
              {reverseMessage && <p className="field-help">{reverseMessage}</p>}
              <PlaceCredits html={credits} />
              {area === "checking" && (
                <p className="field-help" role="status">
                  Checking service area…
                </p>
              )}
              {area === "inside" && (
                <p className="field-help">
                  Inside the service area. Road access still needs route
                  validation.
                </p>
              )}
              {area === "outside" && (
                <Status error>
                  Outside the service area. Move your pin to another pickup or
                  destination.
                </Status>
              )}
              {area === "unavailable" && (
                <>
                  <Status error>
                    The service area couldn’t be checked. Your coordinates are
                    retained.
                  </Status>
                  <Button
                    emphasis="outline"
                    disabled={locked}
                    onClick={() => setCheckAttempt((n) => n + 1)}
                  >
                    Retry location check
                  </Button>
                </>
              )}
            </>
          )}
          {value.confirmedAt && value.point ? (
            <div
              className="my-4 grid gap-2.5 rounded-[0.8rem] border border-[var(--color-border)] bg-[var(--color-accent)] p-4"
              role="status"
            >
              <Status>
                {kind === "pickup" ? "Pickup" : "Destination"} pin confirmed.
                You can change it if this is the wrong meeting point.
              </Status>
              <Button
                emphasis="outline"
                disabled={locked}
                onClick={clearConfirmation}
              >
                Change {label} pin
              </Button>
            </div>
          ) : null}
          {pendingConfirm ? (
            <div className="my-4 grid gap-2.5 rounded-[0.8rem] border border-[var(--color-border)] bg-[var(--color-accent)] p-4">
              <Status>
                {confirmHint ||
                  automatic.message ||
                  `Pin ready for your ${label}. Confirm a safe, reachable point — an address suggestion does not verify which side of the road or terminal is accessible.`}
              </Status>
              {error && <Status error>{error}</Status>}
              <Button
                ref={confirmButton}
                busy={busy === "confirm"}
                disabled={!canConfirm}
                onClick={() => void confirm()}
              >
                Confirm {label} pin
              </Button>
              <p className="field-help">
                Selecting or auto-filling a location never finishes this step on
                its own.
              </p>
            </div>
          ) : null}
          {!value.point && error && <Status error>{error}</Status>}
          <FormField
            id={`${kind}-landmark`}
            label="Landmark, gate or road side (optional)"
            hint="Add a short note for your co-riders. Check terminal, gate and carriageway access."
          >
            <input
              id={`${kind}-landmark`}
              maxLength={200}
              autoComplete="off"
              disabled={locked}
              value={value.landmark}
              aria-describedby={`${kind}-landmark-help`}
              onChange={(event) => {
                const landmark = event.target.value;
                automatic.cancel();
                setConfirmHint("");
                onChange({
                  ...value,
                  landmark,
                  confirmedAt: null,
                });
              }}
            />
          </FormField>
          <Disclosure title="Enter coordinates manually">
            <div className="mt-2 grid grid-cols-2 gap-3 max-[380px]:grid-cols-1 [&_.field]:mb-0">
              <FormField
                id={`${kind}-latitude`}
                label="Latitude"
                hint="Decimal degrees, −90 to 90."
                error={coordinateError}
              >
                <input
                  ref={coordinate}
                  id={`${kind}-latitude`}
                  inputMode="decimal"
                  value={value.latitude}
                  maxLength={24}
                  disabled={locked}
                  aria-invalid={!!coordinateError}
                  aria-describedby={`${kind}-latitude-help`}
                  onChange={(event) => {
                    const latitude = event.target.value;
                    automatic.cancel();
                    setCoordinateError("");
                    setConfirmHint("");
                    onChange({
                      ...value,
                      latitude,
                      confirmedAt: null,
                    });
                  }}
                />
              </FormField>
              <FormField
                id={`${kind}-longitude`}
                label="Longitude"
                hint="Decimal degrees, −180 to 180."
              >
                <input
                  id={`${kind}-longitude`}
                  inputMode="decimal"
                  value={value.longitude}
                  maxLength={24}
                  disabled={locked}
                  aria-describedby={`${kind}-longitude-help`}
                  onChange={(event) => {
                    const longitude = event.target.value;
                    automatic.cancel();
                    setConfirmHint("");
                    onChange({
                      ...value,
                      longitude,
                      confirmedAt: null,
                    });
                  }}
                />
              </FormField>
            </div>
            <Button emphasis="outline" disabled={locked} onClick={manual}>
              Apply coordinates
            </Button>
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
