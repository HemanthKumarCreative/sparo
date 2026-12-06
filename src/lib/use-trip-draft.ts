"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  emptyTripDraft,
  type TripDraft,
  type TripDraftData,
  type TripDraftWrite,
} from "@costride/shared"
import { ApiError, errorText } from "./api"
import type { useRiderSession } from "./use-rider-session"
import { useUnsavedChanges } from "./use-unsaved-changes"

export function useTripDraft(session: ReturnType<typeof useRiderSession>) {
  const { api, fail, state } = session
  const [data, setData] = useState(emptyTripDraft),
    [saved, setSaved] = useState<TripDraft | null>(null),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [conflict, setConflict] = useState(false),
    [remote, setRemote] = useState<{ draft: TripDraft | null } | null>(null),
    [loadNonce, setLoadNonce] = useState(0)
  const request = useRef<AbortController | null>(null),
    flight = useRef(false),
    pending = useRef<TripDraftWrite | null>(null),
    latest = useRef(data)
  latest.current = data
  const dirty =
    loaded &&
    JSON.stringify(data) !== JSON.stringify(saved?.data ?? emptyTripDraft())
  useUnsavedChanges(dirty)

  useEffect(() => {
    if (loaded || error || state !== "ready") return
    const controller = new AbortController()
    request.current = controller
    let cancelled = false
    setBusy(true)
    setError("")
    void (async () => {
      try {
        const result = await api.tripDraft(controller.signal)
        if (cancelled || controller.signal.aborted) return
        setSaved(result.draft)
        setData(result.draft?.data ?? emptyTripDraft())
        setLoaded(true)
        setConflict(false)
        pending.current = null
      } catch (caught) {
        if (cancelled || controller.signal.aborted) return
        fail(caught)
        setError(errorText(caught))
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [api, fail, state, loaded, error, loadNonce])

  const read = useCallback(async (review = false) => {
    if (flight.current || state !== "ready") return
    if (!review) {
      setLoaded(false)
      setError("")
      setLoadNonce((n) => n + 1)
      return
    }
    const controller = new AbortController()
    request.current = controller
    flight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await api.tripDraft(controller.signal)
      if (controller.signal.aborted) return
      setRemote(result)
    } catch (caught) {
      if (!controller.signal.aborted) {
        fail(caught)
        setError(errorText(caught))
      }
    } finally {
      flight.current = false
      setBusy(false)
    }
  }, [api, fail, state])

  const save = useCallback(async () => {
    if (!loaded || flight.current || state !== "ready" || conflict) return
    const body = pending.current ?? {
        expectedVersion: saved?.version ?? null,
        mutationId: crypto.randomUUID(),
        data: latest.current,
      },
      controller = new AbortController()
    pending.current = body
    request.current = controller
    flight.current = true
    setBusy(true)
    setError("")
    try {
      const result = await api.saveTripDraft(body, controller.signal)
      if (controller.signal.aborted) return
      setSaved(result.draft)
      pending.current = null
    } catch (caught) {
      if (controller.signal.aborted) return
      fail(caught)
      if (caught instanceof ApiError && caught.status === 409) {
        setConflict(true)
        pending.current = null
        setError(
          "This trip draft changed in another session or expired. Review the saved version before replacing it.",
        )
      } else
        setError("Your latest trip edits are not saved. " + errorText(caught))
    } finally {
      flight.current = false
      setBusy(false)
    }
  }, [api, fail, state, loaded, saved, conflict])

  useEffect(() => {
    if (!dirty || busy || error || conflict || state !== "ready") return
    const timer = setTimeout(() => void save(), 800)
    return () => clearTimeout(timer)
  }, [data, dirty, busy, error, conflict, state, save])

  function resolveConflict(keepLocal: boolean) {
    if (!remote) return
    setSaved(remote.draft)
    if (!keepLocal) setData(remote.draft?.data ?? emptyTripDraft())
    setRemote(null)
    setConflict(false)
    setError("")
    pending.current = null
  }

  const update = (
    next: TripDraftData | ((prior: TripDraftData) => TripDraftData),
  ) => setData(next)

  return {
    data,
    saved,
    loaded,
    busy,
    error,
    dirty,
    conflict,
    remote,
    update,
    save,
    reload: read,
    resolveConflict,
  }
}
