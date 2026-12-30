"use client"
import { TravelSkeleton } from "./screen-skeletons"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { TravelAction, TravelView } from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
import { ApiError, errorText, isUncertainMutation } from "../lib/api"
import { BottomSheetQuestion, Button, FormField, Status } from "./ui"

type PromptKind =
  | "ARRIVE"
  | "BOARD"
  | "START_TRANSIT"
  | "MARK_DROP"
  | "COMPLETE"
  | "EXTEND_DEADLINE"
  | "NO_SHOW_REMOVE"

type PromptDef = {
  kind: PromptKind
  title: string
  description: string
  yesLabel: string
  noLabel: string
  yesIntent?: "brand" | "neutral" | "danger"
  build: (travel: TravelView) => TravelAction | null
}

const prompts: PromptDef[] = [
  {
    kind: "ARRIVE",
    title: "Has the cab arrived at this pickup?",
    description:
      "Confirm only when the cab is at the current pickup stop. This starts the pickup wait timer for the rider.",
    yesLabel: "Yes, arrived",
    noLabel: "Not yet",
    build: (travel) => ({
      action: "ARRIVE",
      expectedVersion: travel.version,
      arrivedConfirmed: true,
    }),
  },
  {
    kind: "BOARD",
    title: "Have you boarded the cab?",
    description:
      "Confirm only after you are seated in the cab at this pickup. Co-riders use this to track who is on board.",
    yesLabel: "Yes, I boarded",
    noLabel: "Not yet",
    build: (travel) => ({
      action: "BOARD",
      expectedVersion: travel.version,
    }),
  },
  {
    kind: "START_TRANSIT",
    title: "Has the journey started?",
    description:
      "Confirm only when the cab has left the first pickup with riders on board. This updates the ride status to On the way.",
    yesLabel: "Yes, started",
    noLabel: "Not yet",
    build: (travel) => ({
      action: "START_TRANSIT",
      expectedVersion: travel.version,
      startConfirmed: true,
    }),
  },
  {
    kind: "MARK_DROP",
    title: "Have you reached your drop-off?",
    description:
      "Confirm only after you leave the cab at your destination. This marks your stop complete for the shared route.",
    yesLabel: "Yes, dropped off",
    noLabel: "Not yet",
    build: (travel) => ({
      action: "MARK_DROP",
      expectedVersion: travel.version,
    }),
  },
  {
    kind: "COMPLETE",
    title: "Is the whole journey finished?",
    description:
      "Confirm only after every drop-off is done. This closes travel and opens fare settlement.",
    yesLabel: "Yes, complete",
    noLabel: "Not yet",
    build: (travel) => ({
      action: "COMPLETE",
      expectedVersion: travel.version,
      completeConfirmed: true,
    }),
  },
  {
    kind: "EXTEND_DEADLINE",
    title: "Give this rider more pickup time?",
    description:
      "The pickup wait is running out. Agree only if everyone can wait a bit longer once.",
    yesLabel: "Yes, extend",
    noLabel: "Not now",
    build: (travel) => {
      const deadline = travel.pickupDeadline
      if (!deadline) return null
      return {
        action: "EXTEND_DEADLINE",
        expectedVersion: travel.version,
        deadlineGeneration: deadline.generation,
        extendConfirmed: true,
      }
    },
  },
  {
    kind: "NO_SHOW_REMOVE",
    title: "Remove this rider for no-show?",
    description:
      "The pickup deadline has passed. Confirm only if the rider did not board and the group should continue without them.",
    yesLabel: "Yes, remove",
    noLabel: "Keep waiting",
    yesIntent: "danger",
    build: (travel) => {
      const deadline = travel.pickupDeadline
      if (!deadline) return null
      return {
        action: "NO_SHOW_REMOVE",
        expectedVersion: travel.version,
        subjectId: deadline.riderId,
        deadlineGeneration: deadline.generation,
        removalConfirmed: true,
      }
    },
  },
]

const promptAvailable = (kind: PromptKind, travel: TravelView) => {
  switch (kind) {
    case "ARRIVE":
      return travel.canArrive
    case "BOARD":
      return travel.canBoard
    case "START_TRANSIT":
      return travel.canStartTransit
    case "MARK_DROP":
      return travel.canMarkDrop
    case "COMPLETE":
      return travel.canComplete
    case "EXTEND_DEADLINE":
      return travel.canExtendDeadline
    case "NO_SHOW_REMOVE":
      return travel.canReportNoShow
  }
}

const nextStopKey = (travel: TravelView) => {
  const next = travel.stops.find((stop) => !stop.completed)
  return next?.id ?? "done"
}

const promptKey = (kind: PromptKind, travel: TravelView) =>
  [
    kind,
    travel.version,
    nextStopKey(travel),
    travel.pickupDeadline?.generation ?? 0,
  ].join(":")

export function TravelControls({
  poolId,
  version,
  session,
  active,
  underway,
  onChanged,
}: {
  poolId: string
  version: number
  session: RiderSession
  active: boolean
  underway: boolean
  onChanged: () => Promise<void>
}) {
  const { api, fail, state } = session
  const [travel, setTravel] = useState<TravelView | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState(false)
  const [interruptOpen, setInterruptOpen] = useState(false)
  const [interruptReason, setInterruptReason] = useState("")
  const [activePrompt, setActivePrompt] = useState<PromptDef | null>(null)
  const [snoozed, setSnoozed] = useState<Set<string>>(() => new Set())
  const read = useRef<AbortController | null>(null)
  const write = useRef<AbortController | null>(null)
  const command = useRef<{ signature: string; key: string; uncertain: boolean } | null>(null)

  const load = useCallback(async () => {
    if (!active || state !== "ready" || read.current || write.current) return
    const controller = new AbortController()
    read.current = controller
    setBusy(true)
    setMessage("")
    try {
      const view = await api.poolTravel(poolId, controller.signal)
      if (controller.signal.aborted) return
      setTravel(view)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.code === "INVALID_STATE") {
        setTravel(null)
        return
      }
      fail(error)
      setTravel(null)
      setMessage(errorText(error))
    } finally {
      if (read.current === controller) {
        read.current = null
        setBusy(false)
        setChecked(true)
      }
    }
  }, [active, state, api, poolId, fail])

  useEffect(() => {
    void load()
    return () => {
      read.current?.abort()
      read.current = null
    }
  }, [load, poolId, version])

  const pendingPrompt = useMemo(() => {
    if (!travel) return null
    return (
      prompts.find(
        (prompt) =>
          promptAvailable(prompt.kind, travel) &&
          !snoozed.has(promptKey(prompt.kind, travel)),
      ) ?? null
    )
  }, [travel, snoozed])

  useEffect(() => {
    if (!pendingPrompt) {
      setActivePrompt(null)
      return
    }
    setActivePrompt(pendingPrompt)
  }, [pendingPrompt])

  const run = async (body: TravelAction) => {
    if (write.current || state !== "ready" || !travel) return
    const controller = new AbortController()
    write.current = controller
    const signature = JSON.stringify(body)
    if (command.current?.signature !== signature)
      command.current = { signature, key: createId(), uncertain: false }
    const currentCommand = command.current
    read.current?.abort()
    read.current = null
    setBusy(true)
    setMessage("")
    let saved = false
    let next: TravelView | null = null
    try {
      await api.updateTravel(poolId, body, currentCommand.key, controller.signal)
      if (controller.signal.aborted) return
      saved = true
      command.current = null
      next = await api.poolTravel(poolId, controller.signal)
      if (controller.signal.aborted) return
      await onChanged()
    } catch (error) {
      if (controller.signal.aborted) return
      fail(error)
      if (saved) {
        next = null
        setTravel(null)
        setActivePrompt(null)
        setMessage("Journey update saved. Refresh journey progress to see the latest status.")
        void onChanged()
      } else {
        if (isUncertainMutation(error, currentCommand.uncertain)) currentCommand.uncertain = true
        else command.current = null
        setMessage(errorText(error))
      }
    } finally {
      if (write.current === controller) {
        write.current = null
        setBusy(false)
      }
    }
    if (next) {
      setActivePrompt(null)
      setTravel(next)
    }
  }

  const handlePromptYes = () => {
    if (!travel || !activePrompt) return
    const body = activePrompt.build(travel)
    if (!body) return
    void run(body)
  }

  const handlePromptNo = () => {
    if (!travel || !activePrompt) return
    const key = promptKey(activePrompt.kind, travel)
    setSnoozed((prior) => new Set(prior).add(key))
    setActivePrompt(null)
  }

  const openPrompt = (kind: PromptKind) => {
    const prompt = prompts.find((item) => item.kind === kind)
    if (!prompt || !travel || !promptAvailable(kind, travel)) return
    setSnoozed((prior) => {
      const next = new Set(prior)
      next.delete(promptKey(kind, travel))
      return next
    })
    setActivePrompt(prompt)
  }

  if (!travel && !message) {
    const waiting = underway && active && state === "ready" && (!checked || busy)
    return waiting ? <TravelSkeleton /> : null
  }
  if (!travel) return message ? (
    <section aria-label="Travel progress">
      <Status error>{message}</Status>
      <Button type="button" disabled={!active || busy} onClick={() => void load()}>Refresh journey progress</Button>
    </section>
  ) : null

  const deadline = travel.pickupDeadline
  const sheetOpen = !!activePrompt && active && !interruptOpen

  return (
    <section aria-label="Travel progress" className="travel-controls">
      <h3>Journey progress</h3>
      <p className="field-help">
        Required check-ins open as a bottom sheet. Answer Yes or Not yet to
        continue — the ride status only updates after you confirm.
      </p>
      {message ? <Status error>{message}</Status> : null}
      {travel.interruptReason ? (
        <Status error>Interrupted: {travel.interruptReason}</Status>
      ) : null}
      {deadline ? (
        <Status>
          Pickup wait for rider {deadline.riderId}:{" "}
          {deadline.noShowDue
            ? "deadline passed — co-riders may report a no-show"
            : `${deadline.secondsRemaining}s remaining`}
          {deadline.extended ? " · extended once" : ""}
        </Status>
      ) : null}
      {travel.canArrive ? (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() => openPrompt("ARRIVE")}
        >
          Answer: cab arrived?
        </Button>
      ) : null}
      {travel.canExtendDeadline && deadline ? (
        <Button
          type="button"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() => openPrompt("EXTEND_DEADLINE")}
        >
          Answer: extend pickup wait?
        </Button>
      ) : null}
      {travel.canBoard ? (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() => openPrompt("BOARD")}
        >
          Answer: have you boarded?
        </Button>
      ) : null}
      {travel.canStartTransit ? (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() => openPrompt("START_TRANSIT")}
        >
          Answer: has the journey started?
        </Button>
      ) : null}
      {travel.canMarkDrop ? (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() => openPrompt("MARK_DROP")}
        >
          Answer: reached your drop-off?
        </Button>
      ) : null}
      {travel.canReportNoShow && deadline ? (
        <Button
          type="button"
          intent="danger"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() => openPrompt("NO_SHOW_REMOVE")}
        >
          Answer: remove no-show rider?
        </Button>
      ) : null}
      {travel.canComplete ? (
        <Button
          type="button"
          disabled={!active || busy}
          onClick={() => openPrompt("COMPLETE")}
        >
          Answer: journey finished?
        </Button>
      ) : null}
      {travel.canInterrupt ? (
        <Button
          type="button"
          intent="danger"
          emphasis="outline"
          disabled={!active || busy}
          onClick={() => setInterruptOpen(true)}
        >
          Interrupt journey
        </Button>
      ) : null}

      {activePrompt ? (
        <BottomSheetQuestion
          open={sheetOpen}
          busy={busy}
          message={message}
          title={activePrompt.title}
          description={activePrompt.description}
          yesLabel={activePrompt.yesLabel}
          noLabel={activePrompt.noLabel}
          yesIntent={activePrompt.yesIntent ?? "brand"}
          onYes={handlePromptYes}
          onNo={handlePromptNo}
        />
      ) : null}

      <BottomSheetQuestion
        open={interruptOpen && active}
        busy={busy}
        message={message}
        title="Interrupt this journey?"
        description="Confirm only if the trip ended early. Settlement is handled separately."
        yesLabel="Yes, interrupt"
        noLabel="Keep going"
        yesIntent="danger"
        onYes={() =>
          void run({
            action: "INTERRUPT",
            expectedVersion: travel.version,
            reason: interruptReason.trim() || "Journey interrupted",
            interruptConfirmed: true,
          }).then(() => {
            setInterruptOpen(false)
            setInterruptReason("")
          })
        }
        onNo={() => {
          setInterruptOpen(false)
          setInterruptReason("")
        }}
      >
        <FormField id="travel-interrupt-reason" label="Reason" hint="">
          <textarea
            id="travel-interrupt-reason"
            value={interruptReason}
            onChange={(event) => setInterruptReason(event.target.value)}
            maxLength={300}
            rows={3}
          />
        </FormField>
      </BottomSheetQuestion>
    </section>
  )
}
