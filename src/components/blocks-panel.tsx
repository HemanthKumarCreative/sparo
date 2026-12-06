"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import type { useRiderSession } from "../lib/use-rider-session"
import { errorText } from "../lib/api"
import { Button, Status } from "./ui"

type BlockRow = { id: string; display_name: string; created_at: string }

export function BlocksPanel({
  session,
  active,
}: {
  session: ReturnType<typeof useRiderSession>
  active: boolean
}) {
  const { api, state } = session
  const [items, setItems] = useState<BlockRow[]>([])
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (!active || state !== "ready" || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setMessage("")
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
      setMessage(errorText(error))
    } finally {
      inFlight.current = false
      if (mounted.current) setBusy(false)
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

  const unblock = async (subjectId: string) => {
    if (inFlight.current || state !== "ready") return
    inFlight.current = true
    setBusy(true)
    setMessage("")
    try {
      await api.unblock(subjectId, crypto.randomUUID())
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

  return (
    <section aria-label="Blocked riders" className="blocks-section">
      <h3>Blocked riders</h3>
      <p className="field-help">
        Only you can see this list. Blocking affects future discovery and join
        requests; it does not cancel an active shared ride automatically.
      </p>
      <Button
        type="button"
        emphasis="outline"
        busy={busy}
        disabled={!active || state !== "ready"}
        onClick={() => void refresh()}
      >
        Refresh list
      </Button>
      {!items.length && !busy && <p>You have not blocked any riders.</p>}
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
