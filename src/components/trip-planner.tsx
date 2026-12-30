"use client";
import { LocationSkeleton, RouteStepSkeleton } from "./screen-skeletons"
import { Loading } from "./ui/skeleton"
import { useEffect, useRef, useState } from "react";
import type { MapConfig } from "../../map-config.mjs";
import { cn } from "@/lib/utils";
import type { RiderSession } from "../lib/use-rider-session";
import { useTripDraft } from "../lib/use-trip-draft";
import { Button, ConfirmDialog, Status } from "./ui";
import { LocationEditor, type PlaceCaption } from "./location-editor";
import dynamic from "next/dynamic"
import { ScreenLoading } from "./screen-loading"
import { Icon } from "./workspace-ui";
import type { TripDraftData } from "@costride/shared"
import { selectedStopLabel } from "../lib/place-label"
import type { ScheduleReturn } from "./schedule-publish"

const TripRouteStep = dynamic(() => import("./trip-route-step").then(m => m.TripRouteStep), {
  loading: () => <ScreenLoading><RouteStepSkeleton /></ScreenLoading>,
})

type PlannerStep = "pickup" | "drop" | "review"
type StopKind = "pickup" | "drop"
/** A stop opened from the scheduled review. Kept in memory only. */
type StopEdit = { place: ScheduleReturn; kind: StopKind; original: TripDraftData[StopKind] }

// Destination-first: drop → pickup → review
const entryStep = (data?: TripDraftData): PlannerStep =>
  data?.drop.confirmedAt ? (data.pickup.confirmedAt ? "review" : "pickup") : "drop"

function DraftSummary({ data }: { data?: TripDraftData }) {
  if (!data) return <p>The saved draft was cleared or expired.</p>
  const stop = (kind: "pickup" | "drop") => {
    const place = data[kind]
    return place.landmark || (place.point
      ? selectedStopLabel(kind, place.source) : place.query || "Not set")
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
    [step, setStep] = useState<PlannerStep>("drop"),
    [restored, setRestored] = useState(false),
    [clearing, setClearing] = useState(false),
    [commandPending, setCommandPending] = useState(false),
    [captions, setCaptions] = useState<{ pickup?: PlaceCaption; drop?: PlaceCaption }>({}),
    [revision, setRevision] = useState(0),
    [stopEdit, setStopEdit] = useState<StopEdit | null>(null),
    [returnTo, setReturnTo] = useState<ScheduleReturn | null>(null),
    [discarding, setDiscarding] = useState(false),
    [reviewing, setReviewing] = useState(false),
    title = useRef<HTMLHeadingElement>(null),
    automaticLocationAttempted = useRef(false);
  // Choose the step during render so a restored draft never flashes the first step.
  if (draft.loaded && !restored) {
    setRestored(true)
    setStep(entryStep(draft.data))
  }
  const canEdit = session.state === "ready",
    locating = step !== "review"
  const returning = useRef(false)
  useEffect(() => {
    if (active) {
      // The scheduled review restores its own focus and scroll position.
      if (returning.current) {
        returning.current = false
        return
      }
      if (!document.querySelector(".ride-sheet")) title.current?.focus({ preventScroll: true });
      title.current?.closest(".rider-app-main")?.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [step, active, focusToken]);
  useEffect(() => {
    const app = title.current?.closest(".rider-app") ?? document.querySelector(".rider-app")
    if (!app) return
    if (active && locating) app.setAttribute("data-locating", step)
    else app.removeAttribute("data-locating")
    return () => app.removeAttribute("data-locating")
  }, [active, locating, step]);
  const resolve = (local: boolean) => {
    if (!local) {
      setCaptions({})
      setStopEdit(null)
      setReturnTo(null)
      setDiscarding(false)
      const next = draft.remote?.draft?.data
      setStep(entryStep(next))
      setRevision(n => n + 1)
    }
    draft.resolveConflict(local)
    title.current?.focus()
  }
  const locatingTitle =
    step === "drop"
      ? "Where do you want to go?"
      : step === "pickup"
        ? "Set pickup"
        : "Review your ride"
  const editStop = (place: ScheduleReturn & { target: StopKind }) => {
    setStopEdit({ place, kind: place.target, original: draft.data[place.target] })
    setReturnTo(null)
    setStep(place.target)
  }
  const finishStopEdit = (keep: boolean) => {
    if (!stopEdit) return
    const { kind, original, place } = stopEdit
    if (!keep) draft.update((prior) => ({ ...prior, [kind]: original }))
    returning.current = true
    setReturnTo(place)
    setStopEdit(null)
    setDiscarding(false)
    setStep("review")
  }
  const handleCancelStopEdit = () => {
    if (!stopEdit) return
    const before = stopEdit.original.point, after = draft.data[stopEdit.kind].point
    if (before?.lat !== after?.lat || before?.lng !== after?.lng) setDiscarding(true)
    else finishStopEdit(false)
  }
  const advance = (caption: PlaceCaption | null) => {
    // Without a caption, the review step looks the address up itself.
    setCaptions(prior => ({ ...prior, [step]: caption ?? undefined }))
    if (stopEdit) {
      finishStopEdit(true)
      return
    }
    setStep((current) =>
      current === "drop" ? "pickup" : current === "pickup" ? "review" : current,
    )
  }
  const draftActions = (
    <div className="draft-actions order-3">
      {(draft.busy || draft.conflict || draft.error || draft.dirty) && (
        <p className="field-help">
          <span role="status">{draft.busy ? "Saving your draft…" : "Unsaved changes."}</span>
        </p>
      )}
      <Button
        emphasis="ghost"
        intent="danger"
        disabled={!canEdit || draft.busy || draft.conflict || !!draft.error || commandPending}
        onClick={() => setClearing(true)}
      >
        Clear trip draft
      </Button>
    </div>
  )
  return (
    <div
      className={cn(
        (locating || step === "review") && "trip-locating-shell",
        locating && "flex min-h-0 flex-1 flex-col",
        step === "review" && "trip-review-shell",
      )}
      data-step={step}
    >
      <header className="trip-planner-heading">
        <div className="min-w-0">
          {step !== "drop" && (
            <span className={cn("eyebrow", step === "review" && "sr-only")}>
              Step {step === "pickup" ? 2 : 3} of 3
            </span>
          )}
          <h1
            ref={title}
            tabIndex={-1}
            className={cn(
              locating && "max-md:outline-none",
              locating && "sr-only",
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
      {!draft.loaded ? draft.error ? (
        <div className="trip-load-error">
          <Status error>{draft.error}</Status>
          <Button
            emphasis="outline"
            busy={draft.busy}
            disabled={!canEdit}
            onClick={() => void draft.reload()}
          >
            Retry loading trip
          </Button>
        </div>
      ) : active && (
        <Loading label="Loading your private trip draft…">
          <LocationSkeleton config={config} />
        </Loading>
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
          <div className={cn("flex flex-col", locating && "min-h-0 flex-1")}>
            <div
              className={cn(
                "rounded-[var(--radius-panel)] border border-[var(--color-border)] bg-[var(--color-surface)] p-[clamp(1rem,2.5vw,2rem)] shadow-[0_1px_2px_rgb(28_25_23/0.04),0_12px_32px_rgb(15_61_76/0.05)] max-md:p-[1.15rem]",
                locating || step === "review"
                  ? "order-2 max-md:order-1 max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none"
                  : "order-2",
                locating && "flex min-h-0 flex-1 flex-col",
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
                  onCancel={stopEdit ? handleCancelStopEdit : undefined}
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
                  edit={(kind) => {
                    setReturnTo(null)
                    setStep(kind)
                  }}
                  editStop={editStop}
                  returnTo={returnTo}
                  draftActions={draftActions}
                  onReviewChange={setReviewing}
                  conflict={draft.conflict}
                  draftNotice={!draft.conflict && draft.error ? (
                    <Status error>
                      Trip draft not saved. {draft.error}{" "}
                      <Button type="button" emphasis="outline" busy={draft.busy} onClick={() => void draft.save()}>Retry saving draft</Button>
                    </Status>
                  ) : null}
                  update={(settings) =>
                    draft.update((prior) => ({ ...prior, settings }))
                  }
                  onConfirmed={async () => {
                    setCaptions({})
                    setReturnTo(null)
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
            {step === "review" && !reviewing && draftActions}
          </div>
          <ConfirmDialog
            open={discarding}
            onClose={() => setDiscarding(false)}
            onConfirm={() => finishStopEdit(false)}
            busy={false}
            message=""
            title={`Discard the new ${stopEdit?.kind === "pickup" ? "pickup" : "destination"}?`}
            description="Your trip will keep the place you confirmed before."
            confirmLabel="Discard change"
            cancelLabel="Keep editing"
          />
          <ConfirmDialog
            open={clearing}
            onClose={() => setClearing(false)}
            onConfirm={() => {
              setCaptions({})
              setReturnTo(null)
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
