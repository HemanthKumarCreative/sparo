"use client"
import {
  useContext,
  useEffect,
  useRef,
  type RefObject,
  type Dispatch,
  type SetStateAction,
} from "react"
import {
  ComboBox,
  Group,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  ComboBoxStateContext,
  Text,
} from "react-aria-components"
import { ChevronDown, MapPin, Search, X } from "lucide-react"
import { PlaceCredits } from "./place-credits"
import type { PlaceSearchResult } from "../hooks/use-place-search"

const placeLines = (label: string) => {
  const [primary, ...rest] = label.split(" · ")
  return {
    primary: primary?.trim() || label,
    secondary: rest.join(" · ").trim(),
  }
}

function PlaceSearchActions({
  input,
  label,
  disabled,
  hasQuery,
  clear,
}: {
  input: RefObject<HTMLInputElement | null>
  label: string
  disabled: boolean
  hasQuery: boolean
  clear: () => void
}) {
  const combo = useContext(ComboBoxStateContext),
    opening = useRef<number | null>(null),
    isOpen = combo?.isOpen ?? false
  function cancelOpening() {
    if (opening.current !== null) cancelAnimationFrame(opening.current)
    opening.current = null
  }
  useEffect(() => {
    if (disabled) cancelOpening()
    return cancelOpening
  }, [disabled])
  return (
    <>
      {hasQuery && (
        <button
          type="button"
          className="place-action"
          disabled={disabled}
          aria-label={`Clear ${label} search`}
          onClick={() => {
            cancelOpening()
            clear()
            input.current?.focus({ preventScroll: true })
            combo?.close()
          }}
        >
          <X size={18} strokeWidth={1.85} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="place-action place-action-toggle"
        disabled={disabled}
        aria-label={`Show ${label} suggestions`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        data-open={isOpen || undefined}
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => {
          cancelOpening()
          input.current?.focus({ preventScroll: true })
          opening.current = requestAnimationFrame(() => {
            opening.current = null
            combo?.open(null, "manual")
          })
        }}
      >
        <ChevronDown
          className="place-chevron"
          size={18}
          strokeWidth={1.85}
          aria-hidden="true"
        />
      </button>
    </>
  )
}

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
  return (
    <>
      <ComboBox
        className="place-combobox field"
        inputValue={selectedPlace?.label ?? query}
        value={selectedPlace?.placeId ?? null}
        onChange={(id) => {
          const next = results.find((result) => result.placeId === id) ?? null
          setSelectedPlace(next)
          if (next && next.placeId !== selectedPlace?.placeId)
            void onSelectPlace(next.placeId)
        }}
        onInputChange={(nextQuery) => {
          if (nextQuery === selectedPlace?.label) return
          onInputChange(nextQuery)
        }}
        items={results}
        allowsCustomValue
        allowsEmptyCollection
        isDisabled={locked}
        menuTrigger="input"
        onOpenChange={onOpenChange}
      >
        <Label>Search {label}</Label>
        <Group className="place-input-group" ref={searchGroup}>
          <span className="place-leading" aria-hidden="true">
            <Search size={18} strokeWidth={1.85} />
          </span>
          <Input
            ref={searchInput}
            maxLength={200}
            autoComplete="off"
            placeholder={`Search ${label}, landmark, or area`}
            onCompositionStart={() => {
              onCompositionStart?.()
              setComposing(true)
            }}
            onCompositionEnd={() => setComposing(false)}
            onKeyDownCapture={(event) => {
              if (event.nativeEvent.isComposing && event.key === "Enter")
                event.stopPropagation()
            }}
          />
          <PlaceSearchActions
            input={searchInput}
            label={label}
            disabled={locked}
            hasQuery={!!query}
            clear={onClear}
          />
        </Group>
        <Text slot="description" className="field-help">
          Type at least 2 characters. Select a suggestion, then confirm its pin.
        </Text>
        <Popover
          className="place-popover"
          style={{ width: popupWidth }}
          placement="bottom start"
          shouldCloseOnInteractOutside={(target) =>
            !searchGroup.current?.contains(target)
          }
        >
          <ListBox<PlaceSearchResult>
            className="place-options"
            aria-busy={searching}
            renderEmptyState={() => (
              <div className="place-empty">
                <MapPin size={18} strokeWidth={1.85} aria-hidden="true" />
                <p>
                  {searching
                    ? "Searching places…"
                    : searchError ||
                      (query.trim().length < 2
                        ? "Enter at least 2 characters."
                        : "No suggestions. Try a different name or enter coordinates.")}
                </p>
              </div>
            )}
          >
            {(item) => {
              const lines = placeLines(item.label)
              return (
                <ListBoxItem
                  id={item.placeId}
                  textValue={item.label}
                  className="place-option"
                >
                  <span className="sr-only">{item.label}</span>
                  <span className="place-option-mark" aria-hidden="true">
                    <MapPin size={16} strokeWidth={1.85} />
                  </span>
                  <span className="place-option-copy" aria-hidden="true">
                    <span className="place-option-title">{lines.primary}</span>
                    {lines.secondary ? (
                      <span className="place-option-meta">
                        {lines.secondary}
                      </span>
                    ) : null}
                  </span>
                </ListBoxItem>
              )
            }}
          </ListBox>
          <PlaceCredits html={searchCredits} />
        </Popover>
      </ComboBox>
      <PlaceCredits html={selectedCredits} />
    </>
  )
}
