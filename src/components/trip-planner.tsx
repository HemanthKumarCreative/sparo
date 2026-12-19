"use client";
import { useEffect, useRef, useState } from "react";
import type { MapConfig } from "../../map-config.mjs";
import { cn } from "@/lib/utils";
import type { RiderSession } from "../lib/use-rider-session";
import { useTripDraft } from "../lib/use-trip-draft";
import { Button, ConfirmDialog, Status } from "./ui";
import { LocationEditor, type PlaceCaption } from "./location-editor";
import dynamic from "next/dynamic"
import { Icon } from "./workspace-ui";
import type { TripDraftData } from "@costride/shared"

const TripRouteStep = dynamic(() => import("./trip-route-step").then(m => m.TripRouteStep), {
  loading: () => <p role="status">Loading ride details…</p>,
})

function DraftSummary({ data }: { data?: TripDraftData }) {
  if (!data) return <p>The saved draft was cleared or expired.</p>
  const stop = (kind: "pickup" | "drop") => {
    const place = data[kind]
    return place.landmark || (place.point
      ? `${place.point.lat.toFixed(5)}, ${place.point.lng.toFixed(5)}` : place.query || "Not set")
  }
  const settings = data.settings
  return <dl className="draft-summary">
    <div><dt>Pickup</dt><dd>{stop("pickup")}</dd></div>
    <div><dt>Destination</dt><dd>{stop("drop")}</dd></div>
    {settings && <>
      <div><dt>Pickup window</dt><dd>{settings.departureStart.replace("T", " ")} – {settings.departureEnd.replace("T", " ")} · {settings.timeZone ?? "Asia/Kolkata"}</dd></div>
      <div><dt>Party</dt><dd>{settings.seatsNeeded} seat(s) · {settings.luggageUnits} luggage unit(s)
        {settings.womenOnly && " · Women only"}{settings.menOnly && " · Men only"}{settings.verifiedOnly && " · Phone preference"}
        {settings.flightNumber && " · " + settings.flightNumber}</dd></div>
    </>}
  </dl>
}

export function TripPlanner({
  session,
  config,
  active,
  focusToken,
  onOpenRides,
}: {
  session: RiderSession;
  config: MapConfig | null;
  active: boolean;
  focusToken: number;
  onOpenRides: (poolId?: string) => void
}) {
  const draft = useTripDraft(session),
    [step, setStep] = useState<"pickup" | "drop" | "review">("drop"),
    [clearing, setClearing] = useState(false),
    [commandPending, setCommandPending] = useState(false),
    [captions, setCaptions] = useState<{ pickup?: PlaceCaption; drop?: PlaceCaption }>({}),
    [revision, setRevision] = useState(0),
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
    if (active) {
      title.current?.focus({ preventScroll: true });
      title.current?.closest(".rider-app-main")?.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [step, active, focusToken]);
  const resolve = (local: boolean) => {
    if (!local) {
      setCaptions({})
      const next = draft.remote?.draft?.data
      setStep(next?.drop.confirmedAt ? (next.pickup.confirmedAt ? "review" : "pickup") : "drop")
      setRevision(n => n + 1)
    }
    draft.resolveConflict(local)
    title.current?.focus()
  }
  const canEdit = session.state === "ready",
    locating = step !== "review"
  const locatingTitle =
    step === "drop"
      ? "Where do you want to go?"
      : step === "pickup"
        ? "Set pickup"
        : "Review your ride"
  const advance = (caption: PlaceCaption) => {
    setCaptions(prior => ({ ...prior, [step]: caption }))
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
      <header className="trip-planner-heading">
        <div className="min-w-0">
          <span className={cn("eyebrow", step === "review" && "sr-only")}>
            Step {step === "drop" ? 1 : step === "pickup" ? 2 : 3} of 3
          </span>
          <h1
            ref={title}
            tabIndex={-1}
            className={cn(
              locating && "max-md:outline-none",
            )}
          >
            {locatingTitle}
          </h1>
          <p
            className={cn(
              "intro",
            )}
          >
          Confirm your locations and departure details before reviewing matches.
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
          {draft.conflict ? (
            <section className="draft-conflict" aria-label="Trip draft conflict">
              <Status error>Your trip draft changed in another session. Review it before saving.</Status>
              {draft.error && <Status error>{draft.error}</Status>}
              {draft.remote ? <>
                <div className="draft-versions">
                  <div><h2>Your edits</h2><DraftSummary data={draft.data} /></div>
                  <div><h2>Saved draft</h2><DraftSummary data={draft.remote.draft?.data} /></div>
                </div>
                <div className="actions">
                  <Button type="button" disabled={commandPending} onClick={() => resolve(false)}>Use saved draft</Button>
                  <Button type="button" disabled={commandPending} emphasis="outline" onClick={() => resolve(true)}>Save my edits instead</Button>
                </div>
              </> : (
                <Button type="button" busy={draft.busy} onClick={() => void draft.reload(true)}>Review saved draft</Button>
              )}
            </section>
          ) : draft.error ? (
            <section className="draft-conflict" aria-label="Unsaved draft">
              <Status error>Trip draft not saved. {draft.error}</Status>
              <Button type="button" emphasis="outline" busy={draft.busy} onClick={() => void draft.save()}>Retry saving draft</Button>
            </section>
          ) : null}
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
                  key={step + revision}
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
                  key={revision}
                  captions={captions}
                  commandPending={commandPending}
                  onPendingChange={setCommandPending}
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
                  onConfirmed={async () => {
                    setCaptions({})
                    automaticLocationAttempted.current = false
                    // Clear the draft while still on review so LocationEditor
                    // cannot remount with the previous pins before reset lands.
                    setCommandPending(false)
                    setStep("drop")
                    await draft.reset()
                  }}
                />
              )}
            </div>
            <div className="draft-actions order-3">
              <p className="field-help">
                <span role="status">{draft.busy ? "Saving your draft…" : draft.conflict || draft.error || draft.dirty ? "Unsaved changes." : "Only you can see this draft."}</span>{" "}
                {config &&
                  "Map providers see the area you view."}
              </p>
              <Button
                emphasis="ghost"
                intent="danger"
                disabled={!canEdit || draft.busy || draft.conflict || !!draft.error || commandPending}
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
              setCaptions({})
              automaticLocationAttempted.current = false
              setStep("drop")
              setRevision(n => n + 1)
              setClearing(false)
              void draft.reset()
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
