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

const categories = [
  { value: "HARASSMENT", label: "Harassment or intimidation" },
  { value: "SAFETY", label: "Safety concern during travel" },
  { value: "PAYMENT", label: "Payment or fare disagreement" },
  { value: "NO_SHOW", label: "False no-show accusation" },
  { value: "OTHER", label: "Other concern" },
] as const

export function ReportHelp({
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
  const [category, setCategory] = useState<(typeof categories)[number]["value"]>(
    "SAFETY",
  )
  const [note, setNote] = useState("")
  const [preserve, setPreserve] = useState(false)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const coRiders = otherRiders(pool.riders, session.profile?.id)
  const subjectId = coRiders.find(rider => rider.riderId === selection)?.riderId ?? ""

  const submit = async (alsoBlock: boolean) => {
    if (!active || busy || state !== "ready" || !subjectId) return
    setBusy(true)
    setMessage("")
    try {
      await api.createReport(
        {
          poolId: pool.id,
          subjectId,
          category,
          note: note.trim() || undefined,
          preserveEvidence: preserve,
        },
        createId(),
      )
      let text =
        "Report received for operator review. This does not connect you to emergency services."
      if (alsoBlock) {
        try {
          const blocked = await api.block(subjectId, createId())
          text += blocked.currentPoolRequiresReview
            ? " Rider blocked. Review your shared ride if it is still active."
            : " Rider blocked from future matches."
        } catch {
          text +=
            " Block could not be applied; try again from Profile → Blocked riders."
        }
      }
      setMessage(text)
      setNote("")
      setSubjectId("")
      setPreserve(false)
    } catch (error) {
      setMessage(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Safety and reporting" className="safety-section">
      <h3>Safety and reporting</h3>
      <p className="field-help">
        Sparo does not provide staffed emergency response. For immediate
        danger, use your device&apos;s emergency call (for example 112 in
        India) or local emergency services.
      </p>
      <div className="actions">
        <Button
          type="button"
          emphasis="outline"
          disabled={!active}
          onClick={() => {
            if (typeof window !== "undefined") window.location.href = "tel:112"
          }}
        >
          Open device emergency call
        </Button>
      </div>
      {!coRiders.length ? (
        <EmptyState icon="shield" title="No co-riders to report">
          Reports require another participant on this trip.
        </EmptyState>
      ) : (
        <>
          <FormField
            id="report-subject"
            label="Co-rider"
            hint="Only riders who shared this trip can be reported."
            error=""
          >
            <Select
              value={subjectId || undefined}
              disabled={!active || busy}
              onValueChange={setSubjectId}
            >
              <SelectTrigger id="report-subject">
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
          <FormField
            id="report-category"
            label="Category"
            hint=""
            error=""
          >
            <Select
              value={category}
              disabled={!active || busy}
              onValueChange={(value) =>
                setCategory(value as (typeof categories)[number]["value"])
              }
            >
              <SelectTrigger id="report-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            id="report-note"
            label="What happened?"
            hint="Up to 500 characters. Stored for moderation review."
            error=""
          >
            <textarea
              id="report-note"
              rows={3}
              maxLength={500}
              value={note}
              disabled={!active || busy}
              onChange={(event) => setNote(event.target.value)}
            />
          </FormField>
          <label className="checkbox-option">
            <input
              type="checkbox"
              checked={preserve}
              disabled={!active || busy}
              onChange={(event) => setPreserve(event.target.checked)}
            />
            <span>Include a snapshot of recent trip chat as evidence</span>
          </label>
          <div className="action-row">
            <Button
              type="button"
              intent="danger"
              emphasis="outline"
              busy={busy}
              disabled={!active || !subjectId || state !== "ready"}
              onClick={() => void submit(false)}
            >
              Submit report
            </Button>
            <Button
              type="button"
              intent="danger"
              busy={busy}
              disabled={!active || !subjectId || state !== "ready"}
              onClick={() => void submit(true)}
            >
              Report and block
            </Button>
          </div>
        </>
      )}
      {message && (
        <Status error={!(message.startsWith("Report received"))}>
          {message}
        </Status>
      )}
    </section>
  )
}
