"use client";
import { createId } from "@/lib/id"
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { RoutePreview, ScheduleDetails } from "@costride/shared";
import type { RiderSession } from "../lib/use-rider-session";
import { ApiError, errorText, isUncertainMutation } from "../lib/api";
import { placeLines } from "../lib/place-label"
import { isPinProblem, scheduleFixLabels, scheduleFixSubject, scheduleRecovery, type ScheduleFix, type ScheduleRecovery } from "../lib/schedule-labels"
import { companyLabel, luggageLabel, scheduleDeadline, scheduleTooSoon, scheduleWindow, seatsLabel } from "../lib/schedule-review"
import { useDeadlineClock } from "../lib/use-deadline-clock"
import { Button, Status } from "./ui";
import { SkeletonText } from "./ui/skeleton"
import { Icon, type IconName } from "./workspace-ui"
import { CreditSkeleton, RouteEstimateSkeleton } from "./screen-skeletons"
import { PlaceCredits } from "./place-credits"

export type ScheduleEdit = Exclude<ScheduleFix, "rides"> | "seats" | "flight"
export type ScheduleReturn = { target: ScheduleEdit; scrollTop: number }
type StopKind = "pickup" | "drop"
type Stop = { label: string; pending: boolean }
type Failure = ScheduleRecovery & { message: string; subject: string }

const STOP_NAMES: Record<StopKind, string> = { pickup: "Pickup", drop: "Destination" }
const STOPS: StopKind[] = ["pickup", "drop"]
/** A taller bar would leave too little room to read the trip. */
const MAX_PINNED_SHARE = 1 / 3
const MIN_PINNED_VIEWPORT = 520

export function SchedulePublish({
  details,
  timeZone,
  session,
  active,
  stops,
  credits,
  preview,
  previewError,
  previewPending,
  returnTo,
  editing,
  notice,
  draftActions,
  onRetryPreview,
  onEdit,
  onBack,
  onOpenRides,
  onPublished,
  onPendingChange,
}: {
  details: ScheduleDetails;
  timeZone: string;
  session: RiderSession;
  active: boolean;
  stops: Record<StopKind, Stop>
  credits: string[]
  preview: RoutePreview | null
  previewError: { code: string; message: string } | null
  previewPending: boolean
  /** Where the rider was before editing a stop. */
  returnTo?: ScheduleReturn | null | undefined
  editing: boolean
  notice: string
  draftActions?: ReactNode
  onRetryPreview: () => void
  onEdit: (target: ScheduleEdit, scrollTop: number) => void
  onBack: () => void
  onOpenRides: () => void;
  onPublished?: () => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState<Failure | null>(null),
    [uncertain, setUncertain] = useState(false);
  const [expanded, setExpanded] = useState(false)
  const [clamped, setClamped] = useState(false)
  const id = useId()
  const root = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const restore = useRef<ScheduleReturn | null>(returnTo ?? null)
  const scroller = () => root.current?.closest<HTMLElement>(".rider-app-main") ?? null

  const restoreFocus = () => {
    const place = restore.current
    if (!place) return false
    restore.current = null
    scroller()?.scrollTo({ top: place.scrollTop, behavior: "instant" })
    const target = root.current?.querySelector<HTMLButtonElement>(`[data-edit="${place.target}"]:not(:disabled)`)
    ;(target ?? title.current)?.focus({ preventScroll: true })
    return true
  }

  // Survives a repeated effect run, which must not undo the restored focus.
  const resumed = useRef(returnTo ?? null)
  useEffect(() => {
    if (!active) resumed.current = null
    if (!active || !title.current) return
    restore.current ??= resumed.current
    if (restoreFocus()) return
    title.current.focus({ preventScroll: true })
    scroller()?.scrollTo({ top: 0, behavior: "instant" })
    // Runs when the page is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  const wasEditing = useRef(editing)
  useEffect(() => {
    const closed = wasEditing.current && !editing
    wasEditing.current = editing
    if (closed && active) restoreFocus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, active])

  // Keep focused rows clear of the pinned bar, and unpin it when it grows too tall.
  useLayoutEffect(() => {
    const node = bar.current
    const main = scroller()
    if (!active || !node || !main) return
    const measure = () => {
      const height = node.offsetHeight
      const pinned = window.innerHeight > MIN_PINNED_VIEWPORT && height <= window.innerHeight * MAX_PINNED_SHARE
      node.toggleAttribute("data-pinned", pinned)
      main.style.scrollPaddingBottom = pinned ? `${height + 8}px` : ""
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    window.addEventListener("resize", measure)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
      main.style.scrollPaddingBottom = ""
    }
  }, [active])

  const pickupLabel = stops.pickup.label, dropLabel = stops.drop.label
  const stopsPending = stops.pickup.pending || stops.drop.pending
  useLayoutEffect(() => {
    const node = root.current
    if (!active || !node || expanded) return
    const lines = [...node.querySelectorAll<HTMLElement>(".schedule-stop-address")]
    const measure = () => setClamped(lines.some((line) => line.scrollHeight > line.clientHeight + 1))
    measure()
    const observer = new ResizeObserver(measure)
    for (const line of lines) observer.observe(line)
    return () => observer.disconnect()
  }, [active, expanded, pickupLabel, dropLabel, stopsPending])

  const pending = useRef<{ key: string; details: ScheduleDetails } | null>(
      null,
    ),
    request = useRef<AbortController | null>(null),
    mounted = useRef(true);
  useEffect(() => {
    onPendingChange?.(busy || uncertain);
  }, [busy, uncertain, onPendingChange]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);

  const { trip, flightNumber } = details
  const { start, end } = trip.departureWindow
  const now = useDeadlineClock(active, [scheduleDeadline(start)])
  const when = scheduleWindow(start, end, timeZone, now)
  const locked = busy || uncertain || !active || session.state !== "ready"
  const tooSoon = !busy && !uncertain && scheduleTooSoon(start, now)
  const shown = failure && failure.subject === scheduleFixSubject(failure.fixes, details) ? failure : null

  // The disabled submit button drops focus while publishing.
  useEffect(() => {
    if (!busy && failure && document.activeElement === document.body) submit.current?.focus({ preventScroll: false })
  }, [busy, failure])

  const handleEdit = (target: ScheduleEdit) => {
    if (locked) return
    const scrollTop = scroller()?.scrollTop ?? 0
    restore.current = { target, scrollTop }
    onEdit(target, scrollTop)
  }
  const handleFix = (fix: ScheduleFix) => (fix === "rides" ? onOpenRides() : handleEdit(fix))

  async function publish() {
    if (!active || session.state !== "ready" || request.current) return;
    // An unconfirmed request must be resent unchanged, however late it is.
    if (!pending.current && scheduleTooSoon(start)) {
      handleEdit("when")
      return
    }
    pending.current ??= { key: createId(), details };
    const command = pending.current,
      controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFailure(null);
    try {
      await session.api.createSchedule(
        command.details,
        command.key,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;
      pending.current = null;
      setUncertain(false);
      onPublished?.();
      onOpenRides();
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      session.fail(error);
      const unknown = isUncertainMutation(error, uncertain);
      setUncertain(unknown);
      if (!unknown) pending.current = null;
      const recovery: ScheduleRecovery = unknown ? { fixes: ["rides"], retry: false } : scheduleRecovery(error)
      setFailure({
        ...recovery,
        subject: scheduleFixSubject(recovery.fixes, command.details),
        message: unknown
          ? "Publishing could not be confirmed. Retry the same request or open My rides to check the saved schedule. Editing is paused until then."
          : error instanceof ApiError && error.code === "INVALID_DEPARTURE"
            ? "Your pickup window is no longer valid. Choose another time."
            : errorText(error),
      })
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (mounted.current) setBusy(false);
      }
    }
  }

  const rows: { target: ScheduleEdit; icon: IconName; name: string; value: string; note?: string; action?: string }[] = [
    { target: "seats", icon: "person", name: "Seats", value: seatsLabel(trip.seatsNeeded) },
    { target: "bags", icon: "luggage", name: "Luggage", value: luggageLabel(trip.luggageUnits) },
    {
      target: "people", icon: "users", name: "Co-riders", value: companyLabel(trip),
      ...(trip.verifiedOnly ? { note: "Phone-verified only" } : {}),
    },
    flightNumber
      ? { target: "flight", icon: "plane", name: "Flight number", value: flightNumber, note: "Delays aren’t tracked automatically." }
      : { target: "flight", icon: "plane", name: "Flight number", value: "Add flight number (optional)", action: "Add flight number (optional)" },
  ]

  const fixButtons = (fixes: ScheduleFix[]) => fixes.length > 0 && (
    <div className="schedule-fixes">
      {fixes.map((fix) => (
        <Button key={fix} type="button" emphasis="outline" disabled={fix === "rides" ? busy : locked} onClick={() => handleFix(fix)}>
          {scheduleFixLabels[fix]}
        </Button>
      ))}
    </div>
  )

  const submitLabel = busy
    ? "Publishing…"
    : uncertain
      ? "Retry scheduled publishing"
      : shown?.retry ? "Try again" : "Publish scheduled trip"

  return (
    <section ref={root} className="schedule-review" aria-label="Scheduled trip review">
      <div className="schedule-review-body">
        <div className="schedule-review-head">
          <Button type="button" emphasis="ghost" intent="neutral" className="schedule-back" aria-label="Back to ride setup" disabled={busy || uncertain} onClick={onBack}>
            <Icon name="arrowLeft" size="md" />
          </Button>
          <h2 ref={title} tabIndex={-1}>Review your scheduled trip</h2>
          {draftActions}
        </div>

        <div className="schedule-when" data-invalid={tooSoon || undefined}>
          <div className="schedule-when-top">
            <h3>Pickup time</h3>
            <Button
              type="button"
              emphasis="outline"
              className="schedule-when-edit"
              data-edit="when"
              aria-label="Edit pickup time"
              aria-describedby={`${id}-when-value${tooSoon ? ` ${id}-when-error` : ""}`}
              disabled={locked}
              onClick={() => handleEdit("when")}
            >
              <Icon name="pencil" size="sm" />
              Edit
            </Button>
          </div>
          <div id={`${id}-when-value`} className="schedule-when-value">
            <p className="schedule-when-time">{when.time}</p>
            <p className="schedule-when-date">{when.date}</p>
            <p className="schedule-when-zone">{when.zone}</p>
          </div>
          {tooSoon && (
            <p id={`${id}-when-error`} className="schedule-when-error" role="status">
              <Icon name="warning" size="sm" />
              <span>This pickup is less than 30 minutes away. Choose a later time.</span>
            </p>
          )}
        </div>

        <div className="schedule-group">
          <h3 id={`${id}-route`}>Route</h3>
          <div className="schedule-card">
            <ol className="schedule-stops" aria-labelledby={`${id}-route`} data-expanded={expanded || undefined}>
              {STOPS.map((kind, index) => {
                const stop = stops[kind]
                const lines = placeLines(stop.label)
                const snap = preview?.route.waypoints[index]
                const far = preview && snap && snap.distanceM > preview.snapWarningM ? Math.round(snap.distanceM) : null
                return (
                  <li key={kind} data-kind={kind}>
                    <button
                      type="button"
                      className="schedule-row schedule-stop"
                      data-edit={kind}
                      aria-describedby={far !== null ? `${id}-${kind}-warning` : undefined}
                      disabled={locked}
                      onClick={() => handleEdit(kind)}
                    >
                      <span className="schedule-stop-mark" aria-hidden="true" />
                      <span className="schedule-row-copy">
                        <span className="schedule-row-name"><span className="sr-only">Edit </span>{STOP_NAMES[kind]}</span>{" "}
                        {stop.pending ? (
                          <>
                            <strong><span className="sr-only">finding address</span><SkeletonText>MG Road Metro Station</SkeletonText></strong>
                            <span className="schedule-row-note"><SkeletonText>Ashok Nagar, Bengaluru</SkeletonText></span>
                          </>
                        ) : (
                          <>
                            <strong>{lines.primary}</strong>{" "}
                            {lines.secondary && <span className="schedule-row-note schedule-stop-address">{lines.secondary}</span>}
                          </>
                        )}
                      </span>
                      <Icon name="pencil" size="sm" className="schedule-row-edit" />
                    </button>
                    {far !== null && (
                      <p id={`${id}-${kind}-warning`} className="schedule-stop-warning">
                        <Icon name="warning" size="sm" />
                        <span>The road is {far} m from this pin. Check access and edit the pin if needed.</span>
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
            {(clamped || expanded) && (
              <button type="button" className="schedule-expand" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>
                {expanded ? "Show shorter addresses" : "Show full addresses"}
                <Icon name={expanded ? "chevronUp" : "chevronDown"} size="sm" />
              </button>
            )}
            <div className="schedule-estimate">
              {preview ? (
                <p>
                  <Icon name="route" size="sm" />
                  <span>{(preview.route.distanceM / 1000).toFixed(1)} km · about {Math.max(1, Math.ceil(preview.route.durationS / 60))} min without traffic</span>
                </p>
              ) : previewError ? (
                isPinProblem(previewError.code) ? (
                  <div className="schedule-estimate-problem">
                    <p role="status"><Icon name="warning" size="sm" /><span>{previewError.message}</span></p>
                    {fixButtons(["pickup", "drop"])}
                  </div>
                ) : (
                  <div className="schedule-estimate-retry">
                    <p role="status">Couldn’t estimate the drive. You can still publish.</p>
                    <Button type="button" emphasis="ghost" disabled={locked} onClick={onRetryPreview}>Retry</Button>
                  </div>
                )
              ) : previewPending && <RouteEstimateSkeleton />}
            </div>
          </div>
          {!credits.length && stopsPending ? <CreditSkeleton /> : <PlaceCredits html={credits} />}
        </div>

        <div className="schedule-group">
          <h3 id={`${id}-details`}>Trip details</h3>
          <ul className="schedule-card schedule-rows" aria-labelledby={`${id}-details`}>
            {rows.map((row) => (
              <li key={row.target}>
                <button
                  type="button"
                  className="schedule-row"
                  data-edit={row.target}
                  data-empty={row.action ? true : undefined}
                  aria-describedby={row.note ? `${id}-${row.target}-note` : undefined}
                  disabled={locked}
                  onClick={() => handleEdit(row.target)}
                >
                  <Icon name={row.icon} size="md" className="schedule-row-icon" />
                  <span className="schedule-row-copy">
                    {!row.action && <span className="schedule-row-name"><span className="sr-only">Edit </span>{row.name}</span>}{" "}
                    <strong>{row.value}</strong>
                    {row.note && <span id={`${id}-${row.target}-note`} className="schedule-row-note" aria-hidden="true">{row.note}</span>}
                  </span>
                  <Icon name={row.action ? "plus" : "pencil"} size="sm" className="schedule-row-edit" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="schedule-next">
          <h3>What happens next</h3>
          <p className="schedule-next-lead">
            <Icon name="clock" size="md" />
            <span>Reconfirm in My rides from {when.reconfirmFrom}</span>
          </p>
          <p>The trip expires if it isn’t activated by {when.expiresAt}. You can see compatible matches and cancel in My rides.</p>
        </div>

      </div>

      <div ref={bar} className="schedule-bar">
        <div className="schedule-notice" role="status">{busy || failure ? "" : notice}</div>
        <span className="sr-only" role="status">{busy ? "Publishing your scheduled trip" : ""}</span>
        {shown && (
          <div className="schedule-failure">
            <Status error>{shown.message}</Status>
            {fixButtons(shown.fixes)}
          </div>
        )}
        <p id={`${id}-terms`} className="schedule-terms">No cab, co-rider or fare is reserved yet.</p>
        <Button
          ref={submit}
          type="button"
          className="schedule-submit"
          busy={busy}
          aria-describedby={`${id}-terms`}
          disabled={!active || session.state !== "ready"}
          onClick={() => void publish()}
        >
          {submitLabel}
        </Button>
      </div>
    </section>
  );
}
