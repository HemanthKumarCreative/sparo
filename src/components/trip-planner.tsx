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

const stepButton = (current: boolean) =>
  cn(
    "!min-h-12 !justify-start !border-[var(--color-border)] !px-4 !py-3 !text-[0.86rem] max-md:!justify-center max-md:!rounded-[0.6rem] max-md:!px-1.5 max-md:!py-2 max-md:!text-[0.72rem]",
    current &&
      "!border-[var(--color-primary)] !bg-[var(--color-accent)] !text-[var(--color-primary)] hover:!bg-[var(--color-accent)]",
  );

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
    [step, setStep] = useState<"pickup" | "drop" | "review">("pickup"),
    [clearing, setClearing] = useState(false),
    title = useRef<HTMLHeadingElement>(null),
    restored = useRef(false),
    automaticLocationAttempted = useRef(false);
  useEffect(() => {
    if (draft.loaded && !restored.current) {
      restored.current = true;
      if (draft.data.pickup.confirmedAt)
        setStep(draft.data.drop.confirmedAt ? "review" : "drop");
    }
  }, [draft.loaded, draft.data]);
  useEffect(() => {
    if (active) title.current?.focus();
  }, [step, active, focusToken]);
  const canEdit = session.state === "ready",
    bothConfirmed =
      !!draft.data.pickup.confirmedAt && !!draft.data.drop.confirmedAt,
    locating = step !== "review";
  const renderStepNav = () => (
    <nav
      className="grid grid-cols-3 gap-2 max-md:gap-1.5"
      aria-label="Location steps"
    >
      <Button
        className={stepButton(step === "pickup")}
        emphasis={step === "pickup" ? "solid" : "outline"}
        aria-current={step === "pickup" ? "step" : undefined}
        onClick={() => setStep("pickup")}
      >
        1 · Pickup {draft.data.pickup.confirmedAt ? "✓" : ""}
      </Button>
      <Button
        className={stepButton(step === "drop")}
        emphasis={step === "drop" ? "solid" : "outline"}
        aria-current={step === "drop" ? "step" : undefined}
        onClick={() => setStep("drop")}
      >
        2 · Destination {draft.data.drop.confirmedAt ? "✓" : ""}
      </Button>
      <Button
        className={stepButton(step === "review")}
        emphasis={step === "review" ? "solid" : "outline"}
        aria-current={step === "review" ? "step" : undefined}
        disabled={!bothConfirmed}
        onClick={() => setStep("review")}
      >
        Review pins
      </Button>
    </nav>
  );
  return (
    <div
      className={cn(
        locating &&
          "max-md:pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))]",
      )}
    >
      <header
        className={cn(
          "mb-8 flex items-start justify-between gap-6 max-md:mb-6 max-md:gap-4",
          locating && "max-md:mb-3 max-md:items-center",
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
            className={cn(locating && "max-md:!text-[1.45rem] max-md:!mb-0")}
          >
            Where are you going?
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
            className="flex items-center gap-2 text-[0.78rem] font-semibold text-[var(--color-primary)] before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:content-['']"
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
                    draft.resolveConflict(false);
                    setStep("pickup");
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
          {locating && (
            <p className="mb-3 hidden text-[0.78rem] font-semibold text-[var(--color-muted)] max-md:block">
              Step {step === "pickup" ? "1" : "2"} of 3 ·{" "}
              {step === "pickup" ? "Pickup" : "Destination"}
            </p>
          )}
          <div className="flex flex-col">
            <div
              className={cn(
                "rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-[clamp(1rem,2.5vw,2rem)] shadow-[0_1px_2px_rgb(28_25_23/0.04),0_12px_32px_rgb(15_61_76/0.05)] max-md:p-[1.15rem]",
                locating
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
                  onChange={(next) =>
                    draft.update((prior) => ({ ...prior, [step]: next }))
                  }
                  onConfirmed={() =>
                    setStep(step === "pickup" ? "drop" : "review")
                  }
                />
              )}
              {step === "review" && (
                <section className="pin-review" aria-label="Your selected route">
                  <h2>
                    {bothConfirmed
                      ? "Both pins confirmed"
                      : "Review your locations"}
                  </h2>
                  <div className="route-summary">
                    {(["pickup", "drop"] as const).map((kind) => (
                      <div className="review-stop" key={kind}>
                        <h3>
                          {kind === "pickup" ? "Pickup" : "Destination"}
                        </h3>
                        <p>
                          {draft.data[kind].landmark ||
                            draft.data[kind].query ||
                            (draft.data[kind].point
                              ? "Selected location"
                              : "Not selected")}
                        </p>
                        <p className="field-help coordinates">
                          {draft.data[kind].point &&
                            `${draft.data[kind].point!.lat.toFixed(6)}, ${draft.data[kind].point!.lng.toFixed(6)} · `}
                          {draft.data[kind].confirmedAt
                            ? "Pin confirmed by you."
                            : "This pin still needs your confirmation."}
                        </p>
                        <Button
                          emphasis="outline"
                          onClick={() => setStep(kind)}
                        >
                          Edit {kind === "pickup" ? "pickup" : "destination"}
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className="field-help">
                    These are your selected coordinates. Road access and route
                    feasibility must still be checked before a ride can be
                    arranged.
                  </p>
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
                </section>
              )}
            </div>
            <div
              className={cn(
                "my-6 max-md:my-5",
                locating
                  ? "order-1 max-md:order-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:my-0 max-md:border-t max-md:border-[var(--color-border)] max-md:bg-[color-mix(in_srgb,var(--color-surface)_96%,transparent)] max-md:px-3 max-md:pt-2.5 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] max-md:shadow-[0_-8px_24px_rgb(15_61_76/0.08)] max-md:backdrop-blur-sm"
                  : "order-1",
              )}
            >
              {renderStepNav()}
            </div>
            <div
              className={cn(
                "draft-actions order-3",
                locating && "max-md:mt-4",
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
              automaticLocationAttempted.current = true;
              draft.update(emptyTripDraft());
              setStep("pickup");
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
