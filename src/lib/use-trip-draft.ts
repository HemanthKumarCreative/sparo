"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  emptyTripDraft,
  type TripDraft,
  type TripDraftData,
  type TripDraftWrite,
} from "@costride/shared"
import { ApiError, errorText } from "./api"
import { createId } from "./id"
import type { useRiderSession } from "./use-rider-session"
import { useUnsavedChanges } from "./use-unsaved-changes"

const draftEqual = (a: TripDraftData, b: TripDraftData) =>
  JSON.stringify(a) === JSON.stringify(b)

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
    latest = useRef(data),
    savedRef = useRef(saved),
    loadedRef = useRef(loaded),
    saveGeneration = useRef(0),
    apiRef = useRef(api),
    failRef = useRef(fail)
  latest.current = data
  savedRef.current = saved
  loadedRef.current = loaded
  apiRef.current = api
  failRef.current = fail
  const dirty = loaded && !draftEqual(data, saved?.data ?? emptyTripDraft())
  useUnsavedChanges(dirty)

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

  const save = useCallback(async () => {
    if (!loadedRef.current || flight.current || state !== "ready") return
    const body = pending.current ?? {
        expectedVersion: savedRef.current?.version ?? null,
        mutationId: createId(),
        data: latest.current,
      },
      controller = new AbortController(),
      generation = ++saveGeneration.current
    pending.current = body
    request.current = controller
    flight.current = true
    setBusy(true)
    setError("")
    setConflict(false)
    setRemote(null)
    try {
      const result = await apiRef.current.saveTripDraft(body, controller.signal)
      if (controller.signal.aborted || generation !== saveGeneration.current)
        return
      setSaved(result.draft)
      pending.current = null
    } catch (caught) {
      if (controller.signal.aborted || generation !== saveGeneration.current)
        return
      if (caught instanceof ApiError && caught.status === 409) {
        // One quiet rebase + retry. Do not leave a pending write that
        // autosave will keep rebasing forever via GET /me/trip-draft.
        try {
          const latestRemote = await apiRef.current.tripDraft(controller.signal)
          if (
            controller.signal.aborted ||
            generation !== saveGeneration.current
          )
            return
          const retry: TripDraftWrite = {
            expectedVersion: latestRemote.draft?.version ?? null,
            mutationId: createId(),
            data: latest.current,
          }
          const retried = await apiRef.current.saveTripDraft(
            retry,
            controller.signal,
          )
          if (
            controller.signal.aborted ||
            generation !== saveGeneration.current
          )
            return
          setSaved(retried.draft)
          pending.current = null
          setConflict(false)
          setError("")
        } catch (retryError) {
          if (
            controller.signal.aborted ||
            generation !== saveGeneration.current ||
            (retryError instanceof ApiError && retryError.code === "ABORTED")
          )
            return
          pending.current = null
          setConflict(true)
          setError(errorText(retryError))
          failRef.current(retryError)
        }
      } else {
        failRef.current(caught)
        pending.current = body
      }
    } finally {
      if (generation === saveGeneration.current) {
        flight.current = false
        setBusy(false)
      }
    }
  }, [state])

  useEffect(() => {
    if (!dirty || busy || state !== "ready") return
    const timer = setTimeout(() => void save(), 800)
    return () => clearTimeout(timer)
  }, [data, dirty, busy, state, save])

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

  const reset = useCallback(async () => {
    const empty = emptyTripDraft()
    const generation = ++saveGeneration.current
    latest.current = empty
    setData(empty)
    setConflict(false)
    setError("")
    setRemote(null)
    request.current?.abort()
    if (state !== "ready") {
      pending.current = null
      setSaved(null)
      flight.current = false
      setBusy(false)
      return
    }
    const body: TripDraftWrite = {
      expectedVersion: savedRef.current?.version ?? null,
      mutationId: createId(),
      data: empty,
    }
    pending.current = body
    const controller = new AbortController()
    request.current = controller
    flight.current = true
    setBusy(true)
    try {
      const result = await apiRef.current.saveTripDraft(body, controller.signal)
      if (controller.signal.aborted || generation !== saveGeneration.current)
        return
      // Persist empty locally even if the server echoes a stale payload.
      setSaved(result.draft ? { ...result.draft, data: empty } : null)
      setData(empty)
      latest.current = empty
      pending.current = null
    } catch (caught) {
      if (controller.signal.aborted || generation !== saveGeneration.current)
        return
      // Keep the local empty draft. On version conflict, rebase once and
      // retry the empty write so Plan a ride stays clear for the rider.
      if (caught instanceof ApiError && caught.status === 409) {
        try {
          const latestRemote = await apiRef.current.tripDraft(controller.signal)
          if (
            controller.signal.aborted ||
            generation !== saveGeneration.current
          )
            return
          const retry: TripDraftWrite = {
            expectedVersion: latestRemote.draft?.version ?? null,
            mutationId: createId(),
            data: empty,
          }
          const retryResult = await apiRef.current.saveTripDraft(
            retry,
            controller.signal,
          )
          if (
            controller.signal.aborted ||
            generation !== saveGeneration.current
          )
            return
          setSaved(
            retryResult.draft
              ? { ...retryResult.draft, data: empty }
              : null,
          )
          setData(empty)
          latest.current = empty
          pending.current = null
          setConflict(false)
          setError("")
        } catch {
          pending.current = null
        }
      } else {
        failRef.current(caught)
        pending.current = body
      }
    } finally {
      if (generation === saveGeneration.current) {
        flight.current = false
        setBusy(false)
      }
    }
  }, [state])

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
