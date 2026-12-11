"use client";
import { useEffect, useRef, useState } from "react";
import {
  emptyTripDraft,
  legacyTripTimeZone,
  type LocationDraft,
} from "@costride/shared";
import type { MapConfig } from "../../map-config.mjs";
import { cn } from "@/lib/utils";
import type { useRiderSession } from "../lib/use-rider-session";
import { useTripDraft } from "../lib/use-trip-draft";
import { Button, ConfirmDialog, Status } from "./ui";
import { LocationEditor } from "./location-editor";
import { TripRouteStep } from "./trip-route-step";
import { Icon } from "./workspace-ui";

function placeSummary(value: LocationDraft) {
  return value.point
    ? `${value.landmark || "Selected pin"} · ${value.point.lat.toFixed(6)}, ${value.point.lng.toFixed(6)}`
    : value.query || "Not selected";
}
export function TripPlanner({
  session,
  config,
  active,
  focusToken,
  onOpenRides,
}: {
  session: ReturnType<typeof useRiderSession>;
  config: MapConfig | null;
  active: boolean;
  focusToken: number;
  onOpenRides: () => void;
}) {
  const draft = useTripDraft(session),
    [step, setStep] = useState<"pickup" | "drop" | "review">("drop"),
    [clearing, setClearing] = useState(false),
    title = useRef<HTMLHeadingElement>(null),
    restored = useRef(false),
    automaticLocationAttempted = useRef(false);
  useEffect(() => {
    if (draft.loaded && !restored.current) {
      restored.current = true;
      // Destination-first: drop → pickup → review
      if (draft.data.drop.confirmedAt && draft.data.pickup.confirmedAt)
        setStep("review");
      else if (draft.data.drop.confirmedAt) setStep("pickup");
      else setStep("drop");
    }
  }, [draft.loaded, draft.data]);
  useEffect(() => {
    if (active) title.current?.focus();
  }, [step, active, focusToken]);
  const canEdit = session.state === "ready",
    locating = step !== "review"
  const locatingTitle =
    step === "drop"
      ? "Where do you want to go?"
      : step === "pickup"
        ? "Set pickup"
        : "Review your ride"
  const advance = () => {
    setStep((current) =>
      current === "drop" ? "pickup" : current === "pickup" ? "review" : current,
    )
  }
  return (
    <div
      className={cn(
        (locating || step === "review") && "trip-locating-shell",
        step === "review" && "trip-review-shell",
      )}
    >
      <header
        className={cn(
          "mb-8 flex items-start justify-between gap-6 max-md:mb-6 max-md:gap-4",
          (locating || step === "review") && "max-md:sr-only max-md:mb-0",
        )}
      >
        <div className="min-w-0">
          <span
            className={cn("eyebrow", locating && "max-md:hidden")}
          >
            Let's go together
          </span>
          <h1
            ref={title}
            tabIndex={-1}
            className={cn(
              locating && "max-md:outline-none",
            )}
          >
            {locating ? locatingTitle : "Where are you going?"}
          </h1>
          <p
            className={cn(
              "intro max-md:text-sm",
              locating && "max-md:hidden",
            )}
          >
            Set your route. Find your people. Share the journey.
          </p>
        </div>
        <span
          className={cn(
            "grid size-[4.5rem] shrink-0 place-items-center rounded-[1.25rem] bg-[var(--color-accent)] text-[var(--color-primary)] max-md:size-12 max-md:rounded-[0.85rem] [&_.icon]:size-8 max-md:[&_.icon]:size-6",
            locating && "max-md:hidden",
          )}
          aria-hidden="true"
        >
          <Icon name="route" />
        </span>
      </header>
      {!draft.loaded ? (
        <>
          <Status error={!!draft.error}>
            {draft.error || "Loading your private trip draft…"}
          </Status>
          {draft.error && (
            <Button
              emphasis="outline"
              busy={draft.busy}
              disabled={!canEdit}
              onClick={() => void draft.reload()}
            >
              Retry loading trip
            </Button>
          )}
        </>
      ) : (
        <>
          <div
            className={cn(
              "flex items-center gap-2 text-[0.78rem] font-semibold text-[var(--color-primary)] before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:content-['']",
              locating && "max-md:sr-only",
            )}
            role="status"
          >
            {draft.busy
              ? "Saving or checking your private draft…"
              : draft.dirty
                ? "Latest edits are not saved yet."
                : draft.saved
                  ? "Draft saved · private for 24 hours"
                  : "Your draft saves privately for 24 hours"}
          </div>
          {draft.error && <Status error>{draft.error}</Status>}
          {draft.error && !draft.conflict && (
            <Button
              emphasis="outline"
              busy={draft.busy}
              disabled={!canEdit}
              onClick={() => void draft.save()}
            >
              Retry saving draft
            </Button>
          )}
          {draft.conflict && !draft.remote && (
            <Button
              emphasis="outline"
              busy={draft.busy}
              disabled={!canEdit}
              onClick={() => void draft.reload(true)}
            >
              Review saved draft
            </Button>
          )}
          {draft.remote && (
            <section
              className="my-4 break-words rounded-xl border border-[var(--color-primary)] bg-[var(--surface-soft)] p-5 text-sm"
              aria-label="Saved draft to review"
            >
              <h2>Saved in another session</h2>
              <p>
                Pickup:{" "}
                {placeSummary(
                  draft.remote.draft?.data.pickup ?? emptyTripDraft().pickup,
                )}
              </p>
              <p>
                Destination:{" "}
                {placeSummary(
                  draft.remote.draft?.data.drop ?? emptyTripDraft().drop,
                )}
              </p>
              <p>
                Pickup timezone:{" "}
                {draft.remote.draft?.data.settings?.timeZone ??
                  legacyTripTimeZone}
              </p>
              <p>
                Earliest pickup:{" "}
                {draft.remote.draft?.data.settings?.departureStart.replace(
                  "T",
                  " ",
                ) || "Not selected"}
                {draft.remote.draft?.data.settings?.departureStartOccurrence
                  ? ` (${draft.remote.draft.data.settings.departureStartOccurrence === "earlier" ? "first" : "second"} occurrence)`
                  : ""}
              </p>
              <p>
                Latest pickup:{" "}
                {draft.remote.draft?.data.settings?.departureEnd.replace(
                  "T",
                  " ",
                ) || "Not selected"}
                {draft.remote.draft?.data.settings?.departureEndOccurrence
                  ? ` (${draft.remote.draft.data.settings.departureEndOccurrence === "earlier" ? "first" : "second"} occurrence)`
                  : ""}
              </p>
              <p>
                Passenger seats:{" "}
                {draft.remote.draft?.data.settings?.seatsNeeded ?? 1}. Luggage
                units: {draft.remote.draft?.data.settings?.luggageUnits || "0"}.
              </p>
              <p>
                Women-only:{" "}
                {draft.remote.draft?.data.settings?.womenOnly ? "Yes" : "No"}.
                Contact-shared only:{" "}
                {draft.remote.draft?.data.settings?.verifiedOnly ? "Yes" : "No"}
                .
              </p>
              <div className="actions">
                <Button
                  emphasis="outline"
                  onClick={() => {
                    const saved = draft.remote?.draft?.data
                    draft.resolveConflict(false)
                    if (saved?.drop.confirmedAt && saved.pickup.confirmedAt)
                      setStep("review")
                    else if (saved?.drop.confirmedAt) setStep("pickup")
                    else setStep("drop")
                  }}
                >
                  Use saved draft
                </Button>
                <Button onClick={() => draft.resolveConflict(true)}>
                  Save my edits instead
                </Button>
              </div>
            </section>
          )}
          <div className="flex flex-col">
            <div
              className={cn(
                "rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-[clamp(1rem,2.5vw,2rem)] shadow-[0_1px_2px_rgb(28_25_23/0.04),0_12px_32px_rgb(15_61_76/0.05)] max-md:p-[1.15rem]",
                locating || step === "review"
                  ? "order-2 max-md:order-1 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none"
                  : "order-2",
              )}
            >
              {step !== "review" && active && (
                <LocationEditor
                  key={step}
                  kind={step}
                  value={draft.data[step]}
                  session={session}
                  config={config}
                  automaticLocationAttempted={automaticLocationAttempted}
                  mapBias={
                    step === "pickup" ? draft.data.drop.point : null
                  }
                  onChange={(next) =>
                    draft.update((prior) => ({ ...prior, [step]: next }))
                  }
                  onPlaceChosen={advance}
                />
              )}
              {step === "review" && (
                <TripRouteStep
                  onOpenRides={onOpenRides}
                  data={draft.data}
                  session={session}
                  config={config}
                  active={active}
                  edit={setStep}
                  conflict={draft.conflict}
                  update={(settings) =>
                    draft.update((prior) => ({ ...prior, settings }))
                  }
                />
              )}
            </div>
            <div
              className={cn(
                "draft-actions order-3",
                (locating || step === "review") && "max-md:hidden",
              )}
            >
              <p className="field-help">
                Only you can see this draft.{" "}
                {config &&
                  "Map providers receive requests for the area you view."}
              </p>
              <Button
                emphasis="ghost"
                intent="danger"
                disabled={!canEdit || draft.busy || draft.conflict}
                onClick={() => setClearing(true)}
              >
                Clear trip draft
              </Button>
            </div>
          </div>
          <ConfirmDialog
            open={clearing}
            onClose={() => setClearing(false)}
            onConfirm={() => {
              automaticLocationAttempted.current = false;
              draft.update(emptyTripDraft());
              setStep("drop");
              setClearing(false);
            }}
            busy={false}
            message=""
            title="Clear this trip draft?"
            description="Your pickup, destination, departure, party details and preferences will be removed from this draft. Existing rides and schedules are unchanged."
            confirmLabel="Clear draft"
            cancelLabel="Keep draft"
          />
        </>
      )}
    </div>
  );
}
