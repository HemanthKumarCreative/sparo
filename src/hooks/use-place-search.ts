"use client"
import { useEffect, useRef, useState, type RefObject } from "react"
import type { Point } from "@costride/shared"
import { ApiError, type RiderApi } from "../lib/api"

export type PlaceSearchResult = { placeId: string; label: string }

export function usePlaceSearch({
  api,
  fail,
  disabled,
  query,
  bias,
  composing,
  searchActive,
}: {
  api: RiderApi
  fail: (error: unknown) => void
  disabled: boolean
  query: string
  bias: Point | null | undefined
  composing: boolean
  searchActive: RefObject<boolean>
}) {
  const [results, setResults] = useState<PlaceSearchResult[]>([])
  const [searchCredits, setSearchCredits] = useState<string[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState("")
  const [searchAttempt, setSearchAttempt] = useState(0)
  const [settled, setSettled] = useState("")
  const resultQuery = useRef(query)
  const biasKey = bias
    ? `${bias.lat.toFixed(5)},${bias.lng.toFixed(5)}`
    : ""
  const biasRef = useRef(bias)
  biasRef.current = bias
  const searchKey = `${query}|${searchAttempt}|${biasKey}`

  useEffect(() => {
    if (resultQuery.current !== query) {
      setResults([])
      setSearchCredits([])
      resultQuery.current = query
    }
    setSearchError("")
    setSearching(false)
    if (
      disabled ||
      composing ||
      !searchActive.current ||
      query.trim().length < 2
    )
      return
    const controller = new AbortController()
    setSearching(true)
    const timer = setTimeout(() => {
      void api
        .searchPlaces(query, controller.signal, biasRef.current ?? undefined)
        .then((response) => {
          if (!controller.signal.aborted) {
            setResults(response.results)
            setSearchCredits(response.attributionHtml ?? [])
          }
        })
        .catch((caught) => {
          if (controller.signal.aborted) return
          fail(caught)
          setSearchError(
            caught instanceof ApiError && caught.status === 429
              ? "Search is busy. Wait a moment and retry."
              : "Place search is unavailable. Your pin is unchanged. Try again.",
          )
        })
        .finally(() => {
          if (controller.signal.aborted) return
          setSearching(false)
          setSettled(searchKey)
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, searchAttempt, composing, api, fail, disabled, biasKey, searchKey])

  return {
    results,
    searchCredits,
    // Pending from the first render of a new query, before the effect starts.
    searching: searching || (!disabled && !composing && searchActive.current &&
      query.trim().length >= 2 && settled !== searchKey),
    searchError,
    searchAttempt,
    setSearchAttempt,
    setResults,
    setSearchCredits,
    setSearchError,
  }
}