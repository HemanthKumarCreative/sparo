"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  emptyTripDraft,
  tripDraftDataSchema,
  type TripDraft,
  type TripDraftData,
  type TripDraftWrite,
} from "../contracts/locations"
import { ApiError, errorText, isUncertainMutation } from "./api"
import { createId } from "./id"
import type { RiderSession } from "./use-rider-session"
import { useUnsavedChanges } from "./use-unsaved-changes"

const draftEqual = (a: TripDraftData, b: TripDraftData) =>
  JSON.stringify(tripDraftDataSchema.safeParse(a).data ?? a) ===
  JSON.stringify(tripDraftDataSchema.safeParse(b).data ?? b)

export function useTripDraft(session: RiderSession) {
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
    latest = useRef(data),
    savedRef = useRef(saved),
    loadedRef = useRef(loaded),
    saveFailed = useRef(false),
    saveInProgress = useRef<Promise<void> | null>(null),
    apiRef = useRef(api),
    failRef = useRef(fail)
  latest.current = data
  savedRef.current = saved
  loadedRef.current = loaded
  apiRef.current = api
  failRef.current = fail
  const dirty = useMemo(
    () => loaded && !draftEqual(data, saved?.data ?? emptyTripDraft()),
    [loaded, data, saved],
  )
  useUnsavedChanges(dirty || conflict || (loaded && (!!error || !!pending.current)))

  // One GET per ready session / explicit reload — never re-subscribe on
  // loaded/error/api identity, which previously re-armed aborted fetches.
  useEffect(() => {
    if (state !== "ready") return
    const controller = new AbortController()
    request.current = controller
    let cancelled = false
    setBusy(true)
    setError("")
    void (async () => {
      try {
        const result = await apiRef.current.tripDraft(controller.signal)
        if (cancelled || controller.signal.aborted) return
        setSaved(result.draft)
        setData(result.draft?.data ?? emptyTripDraft())
        setLoaded(true)
        setConflict(false)
        pending.current = null
      } catch (caught) {
        if (
          cancelled ||
          controller.signal.aborted ||
          (caught instanceof ApiError && caught.code === "ABORTED")
        )
          return
        failRef.current(caught)
        setError(errorText(caught))
        setLoaded(false)
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => {
      cancelled = true
      controller.abort()
      request.current?.abort()
    }
  }, [state, loadNonce])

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
      const result = await apiRef.current.tripDraft(controller.signal)
      if (controller.signal.aborted) return
      setRemote(result)
    } catch (caught) {
      if (
        !controller.signal.aborted &&
        !(caught instanceof ApiError && caught.code === "ABORTED")
      ) {
        failRef.current(caught)
        setError(errorText(caught))
      }
    } finally {
      flight.current = false
      setBusy(false)
    }
  }, [state])

  // Serialize writes. A timed-out write must be resolved with the same payload
  // and mutation id before any newer local edits can be sent.
  const save = useCallback((): Promise<void> => {
    if (saveInProgress.current) return saveInProgress.current
    if (!loadedRef.current || flight.current || state !== "ready" || conflict) return Promise.resolve()
    const body = pending.current ?? {
      expectedVersion: savedRef.current?.version ?? null,
      mutationId: createId(),
      data: latest.current,
    }
    const retrying = !!pending.current
    pending.current = body
    saveFailed.current = false
    const controller = new AbortController()
    request.current = controller
    flight.current = true
    setBusy(true)
    setError("")
    const run = apiRef.current.saveTripDraft(body, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return
        savedRef.current = result.draft
        setSaved(result.draft)
        pending.current = null
      })
      .catch(caught => {
        if (controller.signal.aborted) return
        saveFailed.current = true
        if (caught instanceof ApiError && caught.status === 409) {
          pending.current = null
          setRemote(null)
          setConflict(true)
          return
        }
        if (!isUncertainMutation(caught, retrying)) pending.current = null
        failRef.current(caught)
        setError(errorText(caught))
      })
      .finally(() => {
        flight.current = false
        saveInProgress.current = null
        if (!controller.signal.aborted) setBusy(false)
      })
    saveInProgress.current = run
    return run
  }, [state, conflict])

  useEffect(() => {
    if (!dirty || busy || error || conflict || state !== "ready") return
    const timer = setTimeout(() => void save(), 800)
    return () => clearTimeout(timer)
  }, [data, dirty, busy, error, conflict, state, save])

  function resolveConflict(keepLocal: boolean) {
    if (!remote) return
    saveFailed.current = false
    savedRef.current = remote.draft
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

  const reset = useCallback(async () => {
    // An acknowledged ride can finish while its last draft write is in flight.
    // Queue the clear behind that write. Never overwrite a newer remote draft.
    const empty = emptyTripDraft()
    latest.current = empty
    setData(empty)
    if (saveInProgress.current) await saveInProgress.current
    if (saveFailed.current || conflict || error || pending.current || request.current?.signal.aborted) return
    if (savedRef.current && !draftEqual(savedRef.current.data, empty)) await save()
  }, [save, conflict, error])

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
    reset,
    reload: read,
    resolveConflict,
  }
}
