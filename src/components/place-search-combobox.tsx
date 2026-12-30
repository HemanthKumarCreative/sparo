"use client"
import { Loading, SkeletonText } from "./ui/skeleton"
import {
  useId,
  useState,
  useEffect,
  useRef,
  type RefObject,
  type Dispatch,
  type SetStateAction,
} from "react"
import dynamic from "next/dynamic"
import { Icon } from "./workspace-ui"
import { PlaceCredits } from "./place-credits"
import type { PlaceSearchResult } from "../hooks/use-place-search"
import { placeLines } from "../lib/place-label"

const pendingRows = [
  ["MG Road Metro Station", "Ashok Nagar, Bengaluru"],
  ["Indiranagar", "100 Feet Road, Bengaluru"],
  ["Kempegowda Airport", "Devanahalli, Bengaluru"],
  ["Koramangala", "Bengaluru, Karnataka"],
]

const emptyCopy = ({
  searchError,
  query,
  kind,
}: {
  searchError: string
  query: string
  kind: "pickup" | "drop"
}) => {
  if (searchError)
    return {
      title: searchError,
      hint: "Your pin is unchanged. Try again in a moment.",
    }
  if (query.trim().length < 2)
    return {
      title: "Keep typing",
      hint:
        kind === "pickup"
          ? "Enter at least 2 characters to find a pickup."
          : "Enter at least 2 characters to find a drop-off.",
    }
  return {
    title: "No matches",
    hint: "Try a shorter name, landmark, or nearby area.",
  }
}

// Keep the focused input mounted, including through IME composition. The
// positioning library is needed only when suggestions are actually requested.
const loadPopover = () => import("react-aria-components/Popover").then(m => m.Popover)
const Popover = dynamic(loadPopover, { ssr: false })
const maxListHeight = 400

export function PlaceSearchCombobox({
  label,
  query,
  locked,
  selectedPlace,
  setSelectedPlace,
  results,
  searching,
  searchError,
  searchCredits,
  selectedCredits,
  popupWidth,
  searchGroup,
  searchInput,
  onInputChange,
  onSelectPlace,
  onClear,
  onOpenChange,
  setComposing,
  onCompositionStart,
}: {
  label: string
  query: string
  locked: boolean
  selectedPlace: PlaceSearchResult | null
  setSelectedPlace: Dispatch<SetStateAction<PlaceSearchResult | null>>
  results: PlaceSearchResult[]
  searching: boolean
  searchError: string
  searchCredits: string[]
  selectedCredits: string[]
  popupWidth: number | undefined
  searchGroup: RefObject<HTMLDivElement | null>
  searchInput: RefObject<HTMLInputElement | null>
  onInputChange: (query: string) => void
  onSelectPlace: (placeId: string) => void
  onClear: () => void
  onOpenChange: (open: boolean) => void
  setComposing: Dispatch<SetStateAction<boolean>>
  onCompositionStart?: () => void
}) {
  const kind = label === "pickup" ? "pickup" : "drop"
  const searchPrompt = kind === "drop" ? "Where do you want to go?" : `Search ${label}`
  const empty = emptyCopy({ searchError, query, kind })
  const list = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const composing = useRef(false)
  const activeId = open && results[active] ? list + "-" + active : undefined

  function show(next: boolean) {
    if (!next) setActive(-1)
    if (open === next) return
    setOpen(next)
    onOpenChange(next)
  }
  function choose(item: PlaceSearchResult) {
    if (locked) return
    show(false)
    setSelectedPlace(item)
    if (item.placeId !== selectedPlace?.placeId) onSelectPlace(item.placeId)
  }
  useEffect(() => {
    if (locked && open) {
      setOpen(false)
      setActive(-1)
      onOpenChange(false)
    }
  }, [locked, open, onOpenChange])
  useEffect(() => {
    document.getElementById(list)?.scrollTo({ top: 0 })
  }, [list, results])
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" })
  }, [activeId])

  return (
    <>
      <div className="place-combobox field" data-kind={kind}>
        <div
          className="place-input-group"
          ref={searchGroup}
          data-kind={kind}
          data-busy={searching || undefined}
          data-selected={selectedPlace ? true : undefined}
        >
          <span className="place-leading" aria-hidden="true">
            {searching ? (
              <Icon name="refresh" size="md" className="place-leading-spin" />
            ) : selectedPlace ? (
              <Icon name="check" size="md" />
            ) : (
              <Icon name="search" size="md" />
            )}
          </span>
          <input
            ref={searchInput}
            role="combobox"
            aria-label={searchPrompt}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? list : undefined}
            aria-activedescendant={activeId}
            aria-describedby={list + "-help"}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="search"
            inputMode="search"
            placeholder={searchPrompt}
            value={selectedPlace?.label ?? query}
            disabled={locked}
            onFocus={() => { void loadPopover().catch(() => {}) }}
            onChange={event => {
              setActive(-1)
              onInputChange(event.target.value)
              if (!composing.current) show(true)
            }}
            onCompositionStart={() => {
              composing.current = true
              onCompositionStart?.()
              setComposing(true)
            }}
            onCompositionEnd={() => {
              composing.current = false
              setComposing(false)
              show(true)
            }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || composing.current) {
                if (event.key === "Enter") event.stopPropagation()
                return
              }
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault()
                show(true)
                const count = results.length
                if (count) setActive(event.key === "ArrowDown"
                  ? (active + 1) % count : active <= 0 ? count - 1 : active - 1)
              } else if (event.key === "Enter" && open && results[active]) {
                event.preventDefault()
                choose(results[active])
              } else if (event.key === "Escape" && open) {
                event.preventDefault()
                event.stopPropagation()
                show(false)
              } else if (event.key === "Tab") show(false)
            }}
          />
          {query && (
            <button type="button" className="place-action" disabled={locked}
              aria-label={`Clear ${label} search`}
              onClick={() => {
                show(false)
                onClear()
                searchInput.current?.focus({ preventScroll: true })
              }}
            >
              <Icon name="close" size="md" />
            </button>
          )}
          <button
            type="button"
            className="place-action place-action-toggle"
            disabled={locked}
            aria-label={`Show ${label} suggestions`}
            aria-haspopup="listbox"
            aria-expanded={open}
            data-open={open || undefined}
            onPointerDown={event => event.preventDefault()}
            onClick={() => {
              searchInput.current?.focus({ preventScroll: true })
              show(!open)
            }}
          >
            <span className="sr-only">Suggestions</span>
            <Icon name="chevronDown" size="md" className="place-chevron" />
          </button>
        </div>
        <span id={list + "-help"} className="sr-only">
          Type at least 2 characters, then choose a suggestion.
        </span>
        {open && (
          <Popover
            isOpen
            isNonModal
            triggerRef={searchGroup}
            onOpenChange={show}
            className="place-popover"
            style={{ width: popupWidth ? Math.max(popupWidth, 280) : undefined }}
            placement="bottom"
            offset={8}
            // React Aria shrinks this further to fit the visible viewport.
            maxHeight={maxListHeight}
            containerPadding={12}
            shouldFlip
            shouldCloseOnInteractOutside={target => !searchGroup.current?.contains(target)}
          >
            <div id={list} role="listbox" aria-label={`${label} suggestions`}
              className="place-options" aria-busy={searching} data-empty={!results.length || undefined}>
              {results.map((item, index) => {
                const lines = placeLines(item.label)
                return (
                  <div
                    id={list + "-" + index}
                    key={item.placeId}
                    role="option"
                    aria-label={item.label}
                    aria-selected={item.placeId === selectedPlace?.placeId}
                    className="place-option"
                    data-kind={kind}
                    data-selected={item.placeId === selectedPlace?.placeId || undefined}
                    data-focus-visible={active === index || undefined}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => choose(item)}
                  >
                    <div className="place-option-row" title={item.label}>
                      <span className="place-option-mark" aria-hidden="true">
                        <Icon name="pin" size="sm" />
                      </span>
                      <span className="place-option-copy">
                        <span className="place-option-title">{lines.primary}</span>
                        {lines.secondary ? (
                          <span className="place-option-meta">
                            {lines.secondary}
                          </span>
                        ) : null}
                      </span>
                      {item.placeId === selectedPlace?.placeId && (
                        <span className="place-option-check" aria-hidden="true">
                          <Icon name="check" size="sm" />
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            {!results.length && searching && (
              <Loading label="Searching places…" className="place-options">
                {pendingRows.map(([title, meta]) => (
                  <div key={title} className="place-option" data-kind={kind}>
                    <div className="place-option-row">
                      <span className="place-option-mark skeleton-solid" />
                      <span className="place-option-copy">
                        <span className="place-option-title"><SkeletonText>{title}</SkeletonText></span>
                        <span className="place-option-meta"><SkeletonText>{meta}</SkeletonText></span>
                      </span>
                    </div>
                  </div>
                ))}
              </Loading>
            )}
            {!results.length && !searching && (
              <div className="place-empty" role="status" aria-live="polite">
                <span className="place-empty-mark" aria-hidden="true">
                  <Icon name="pin" size="md" />
                </span>
                <div className="place-empty-copy">
                  <p className="place-empty-title">{empty.title}</p>
                  <p className="place-empty-hint">{empty.hint}</p>
                </div>
              </div>
            )}
            <PlaceCredits html={searchCredits} />
          </Popover>
        )}
      </div>
      <div className="place-selected-credits max-md:hidden">
        <PlaceCredits html={selectedCredits} />
      </div>
    </>
  )
}
