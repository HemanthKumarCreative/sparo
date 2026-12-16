"use client"
import { createId } from "@/lib/id"
import { useState } from "react"
import { otherRiders } from "../lib/rider-label"
import type { MemberPool } from "@costride/shared"
import type { useRiderSession } from "../lib/use-rider-session"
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
  { value: "BLOCK", label: "Prefer not to ride together again" },
] as const

export function FeedbackPanel({
  pool,
  session,
  active,
}: {
  pool: MemberPool
  session: ReturnType<typeof useRiderSession>
  active: boolean
}) {
  const { api, state } = session
  const [selection, setSubjectId] = useState("")
  const [rating, setRating] =
    useState<(typeof ratings)[number]["value"]>("SMOOTH")
  const [note, setNote] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const coRiders = otherRiders(pool.riders, session.profile?.id)
  const subjectId = coRiders.find(rider => rider.riderId === selection)?.riderId ?? ""

  const submit = async () => {
    if (!active || busy || state !== "ready" || !subjectId) return
    setBusy(true)
    setMessage("")
    try {
      const result = await api.createFeedback(
        pool.id,
        { subjectId, rating, note: note.trim() || undefined },
        createId(),
      )
      let text = "Feedback saved."
      if (result.blockSuggested || rating === "BLOCK") {
        try {
          const blocked = await api.block(subjectId, createId())
          text += blocked.currentPoolRequiresReview
            ? " Rider blocked. Review your shared ride if it is still active."
            : " Rider blocked from future matches."
        } catch {
          text +=
            " Block was suggested but could not be applied; try again from Profile → Blocked riders."
        }
      }
      setMessage(text)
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
      <h3>Trip feedback</h3>
      <p className="field-help">
        One rating per co-rider for this trip. Ratings inform trust review; they
        do not prove misconduct on their own.
      </p>
      {!coRiders.length ? (
        <EmptyState icon="person" title="No co-riders">
          Feedback is only available when someone else shared this trip.
        </EmptyState>
      ) : (
        <>
          <FormField id="feedback-subject" label="Co-rider" hint="" error="">
            <Select
              value={subjectId || undefined}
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
              rows={2}
              maxLength={300}
              value={note}
              disabled={!active || busy}
              onChange={(event) => setNote(event.target.value)}
            />
          </FormField>
          <Button
            type="button"
            emphasis="outline"
            busy={busy}
            disabled={!active || !subjectId || state !== "ready"}
            onClick={() => void submit()}
          >
            Save feedback
          </Button>
        </>
      )}
      {message && <Status>{message}</Status>}
    </section>
  )
}
