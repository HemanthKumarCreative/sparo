"use client"
import { Loading, SkeletonText } from "./ui/skeleton"
import { createId } from "@/lib/id"
import { useCallback, useEffect, useRef, useState } from "react"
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

type BlockRow = { id: string; display_name: string; created_at: string }

// A report or rating may succeed even when its optional block fails.
// Only retry the block, using the same rider and idempotency key.
export function useBlockFollowUp(session: RiderSession, active: boolean) {
  const [retry, setRetry] = useState<{ id: string; label: string; key: string } | null>(null)
  const [blocked, setBlocked] = useState("")
  const [blocking, setBlocking] = useState(false)

  function clear() {
    setRetry(null)
    setBlocked("")
  }

  async function block(id: string, label: string, key = createId()) {
    setBlocking(true)
    try {
      const result = await session.api.block(id, key)
      setRetry(null)
      setBlocked(result.currentPoolRequiresReview
        ? "Rider blocked. Review your shared ride if it is still active."
        : "Rider blocked from future matches.")
    } catch {
      setRetry({ id, label, key })
    } finally {
      setBlocking(false)
    }
  }

  const notice = retry ? (
    <div>
      <Status error>We couldn’t confirm the block for {retry.label}.</Status>
      <Button type="button" emphasis="outline" busy={blocking}
        disabled={!active || session.state !== "ready"}
        onClick={() => void block(retry.id, retry.label, retry.key)}>
        Retry blocking {retry.label}
      </Button>
    </div>
  ) : blocked ? <Status>{blocked}</Status> : null
  return { block, blocking, notice, clear }
}

export function BlocksPanel({
  session,
  active,
  candidates = [],
}: {
  session: RiderSession
  active: boolean
  /** Related riders (shared pool / join relationship) available to block. */
  candidates?: { id: string; label: string }[]
}) {
  const { api, state } = session
  const [items, setItems] = useState<BlockRow[]>([])
  const [readError, setReadError] = useState("")
  const [subjectId, setSubjectId] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const mounted = useRef(true)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (!active || state !== "ready" || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setMessage("")
    setReadError("")
    try {
      const data = await api.listBlocks()
      if (!mounted.current) return
      setItems(
        data.items.map((item) => ({
          ...item,
          created_at:
            item.created_at instanceof Date
              ? item.created_at.toISOString()
              : String(item.created_at),
        })),
      )
    } catch (error) {
      if (!mounted.current) return
      setReadError(errorText(error))
    } finally {
      inFlight.current = false
      if (mounted.current) {
        setBusy(false)
        setLoaded(true)
      }
    }
  }, [active, state, api])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (active && state === "ready") void refresh()
  }, [active, state, refresh])

  const block = async () => {
    if (inFlight.current || state !== "ready" || !subjectId) return
    inFlight.current = true
    setBusy(true)
    setMessage("")
    try {
      const result = await api.block(subjectId, createId())
      inFlight.current = false
      setSubjectId("")
      await refresh()
      if (!mounted.current) return
      setMessage(
        result.currentPoolRequiresReview
          ? "Rider blocked. Review your shared ride if it is still active."
          : "Rider blocked from future matches.",
      )
    } catch (error) {
      if (mounted.current) setMessage(errorText(error))
    } finally {
      inFlight.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const unblock = async (id: string) => {
    if (inFlight.current || state !== "ready") return
    inFlight.current = true
    setBusy(true)
    setMessage("")
    try {
      await api.unblock(id, createId())
      inFlight.current = false
      await refresh()
      if (mounted.current)
        setMessage(
          "Block removed. Future matching may include this rider again.",
        )
    } catch (error) {
      if (mounted.current) setMessage(errorText(error))
    } finally {
      inFlight.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const blockedIds = new Set(items.map((item) => item.id))
  const available = candidates.filter((c) => !blockedIds.has(c.id))

  return (
    <section aria-label="Blocked riders" className="blocks-section">
      <h3 className="sr-only">Blocked riders</h3>
      <p className="field-help">
        Only you can see this list. To block a co-rider, open Safety and
        feedback in your ride. Blocking affects future matches. An active
        ride continues until you leave or cancel it.
      </p>
      {available.length > 0 && (
        <div className="trip-details-fields">
          <FormField
            id="block-subject"
            label="Block a related rider"
            hint="Only riders from a shared pool or join relationship appear here."
          >
            <Select
              value={subjectId}
              disabled={!active || busy || state !== "ready"}
              onValueChange={setSubjectId}
            >
              <SelectTrigger id="block-subject" aria-describedby="block-subject-help">
                <SelectValue placeholder="Select a rider" />
              </SelectTrigger>
              <SelectContent>
                {available.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <Button
            type="button"
            intent="danger"
            emphasis="outline"
            busy={busy}
            disabled={!active || state !== "ready" || !subjectId}
            onClick={() => void block()}
          >
            Block rider
          </Button>
        </div>
      )}
      <Button
        type="button"
        emphasis="outline"
        busy={busy}
        disabled={!active || state !== "ready"}
        onClick={() => void refresh()}
      >
        Refresh list
      </Button>
      {readError && <Status error>{readError}</Status>}
      {!loaded && active && state === "ready" && (
        <Loading label="Loading blocked riders…"><p><SkeletonText>You have not blocked any riders.</SkeletonText></p></Loading>
      )}
      {loaded && !items.length && !readError && <p>You have not blocked any riders.</p>}
      <ul className="request-list">
        {items.map((item) => (
          <li className="match-card" key={item.id}>
            <h4>{item.display_name}</h4>
            <Button
              type="button"
              emphasis="ghost"
              disabled={busy || state !== "ready"}
              onClick={() => void unblock(item.id)}
            >
              Unblock
            </Button>
          </li>
        ))}
      </ul>
      {message && <Status>{message}</Status>}
    </section>
  )
}
