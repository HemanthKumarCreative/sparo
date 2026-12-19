"use client"
import { useBlockFollowUp } from "./blocks-panel"
import { createId } from "@/lib/id"
import { useState } from "react"
import { otherRiders } from "../lib/rider-label"
import type { MemberPool } from "@costride/shared"
import type { RiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { Button, FormField, Status } from "./ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"
import { EmptyState } from "./workspace-ui"

const ratings = [
  { value: "SMOOTH", label: "Smooth trip" },
  { value: "LATE", label: "Late or difficult" },
  { value: "REPORT", label: "Needs moderation review" },
  { value: "BLOCK", label: "Block this rider from future matches" },
] as const

export function FeedbackPanel({
  pool,
  session,
  active,
}: {
  pool: MemberPool
  session: RiderSession
  active: boolean
}) {
  const { api, state } = session
  const [selection, setSubjectId] = useState("")
  const [rating, setRating] =
    useState<(typeof ratings)[number]["value"]>("SMOOTH")
  const [note, setNote] = useState("")
  const [message, setMessage] = useState("")
  const [saving, setBusy] = useState(false)
  const followUp = useBlockFollowUp(session, active)
  const busy = saving || followUp.blocking
  const coRiders = otherRiders(pool.riders, session.profile?.id)
  const subject = coRiders.find(rider => rider.riderId === selection)
  const subjectId = subject?.riderId ?? ""

  const submit = async () => {
    if (!active || busy || state !== "ready" || !subject) return
    setBusy(true)
    followUp.clear()
    setMessage("")
    try {
      const result = await api.createFeedback(
        pool.id,
        { subjectId, rating, note: note.trim() || undefined },
        createId(),
      )
      setMessage("Feedback saved.")
      if (result.blockSuggested || rating === "BLOCK") await followUp.block(subjectId, subject.label)
      setRating("SMOOTH")
      setNote("")
      setSubjectId("")
    } catch (error) {
      setMessage(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  if (!["COMPLETED", "SETTLED", "CANCELLED", "EXPIRED"].includes(pool.status))
    return null

  return (
    <section aria-label="Trip feedback" className="feedback-section">
      <p className="field-help">
        Rate each co-rider once per trip. Ratings help with trust reviews but cannot prove misconduct.
      </p>
      {!coRiders.length ? (
        <EmptyState icon="person" title="No co-riders">
          Feedback is only available when someone else shared this trip.
        </EmptyState>
      ) : (
        <>
          <FormField id="feedback-subject" label="Co-rider" hint="" error="">
            <Select
              value={subjectId}
              disabled={!active || busy}
              onValueChange={setSubjectId}
            >
              <SelectTrigger id="feedback-subject">
                <SelectValue placeholder="Select a co-rider" />
              </SelectTrigger>
              <SelectContent>
                {coRiders.map((rider) => (
                  <SelectItem key={rider.riderId} value={rider.riderId}>
                    {rider.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <fieldset>
            <legend>Experience</legend>
            <div className="radio-grid">
              {ratings.map((item) => (
                <label key={item.value} className="radio-option">
                  <input
                    type="radio"
                    name={`feedback-${pool.id}`}
                    value={item.value}
                    checked={rating === item.value}
                    disabled={!active || busy}
                    onChange={() => setRating(item.value)}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <FormField
            id="feedback-note"
            label="Optional note"
            hint="Up to 300 characters."
            error=""
          >
            <textarea
              id="feedback-note"
              aria-describedby="feedback-note-help"
              rows={2}
              maxLength={300}
              value={note}
              disabled={!active || busy}
              onChange={(event) => setNote(event.target.value)}
            />
          </FormField>
          <Button
            type="button"
            intent={rating === "BLOCK" ? "danger" : "brand"}
            busy={busy}
            disabled={!active || !subjectId || state !== "ready"}
            onClick={() => void submit()}
          >
            {rating === "BLOCK" ? "Save feedback and block" : "Save feedback"}
          </Button>
        </>
      )}
      {message && <Status error={message !== "Feedback saved."}>{message}</Status>}
      {followUp.notice}
    </section>
  )
}
