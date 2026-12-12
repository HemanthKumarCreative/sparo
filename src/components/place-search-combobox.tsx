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
import { Icon } from "./workspace-ui"
import { PlaceCredits } from "./place-credits"
import type { PlaceSearchResult } from "../hooks/use-place-search"
import { placeLines } from "../lib/place-label"

const emptyCopy = ({
  searching,
  searchError,
  query,
  kind,
}: {
  searching: boolean
  searchError: string
  query: string
  kind: "pickup" | "drop"
}) => {
  if (searching)
    return {
      title: "Searching places…",
      hint: "Matching nearby names and addresses.",
    }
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
      {hasQuery ? (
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
          <Icon name="close" size="md" />
        </button>
      ) : null}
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
        <span className="sr-only">Suggestions</span>
        <Icon name="chevronDown" size="md" className="place-chevron" />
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
  const kind = label === "pickup" ? "pickup" : "drop"
  const empty = emptyCopy({ searching, searchError, query, kind })
  return (
    <>
      <ComboBox
        className="place-combobox field"
        data-kind={kind}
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
        <Label className="sr-only">Search {label}</Label>
        <Group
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
          <Input
            ref={searchInput}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="search"
            placeholder={
              kind === "pickup" ? "Search pickup" : "Where do you want to go?"
            }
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
        <Text slot="description" className="sr-only">
          Type at least 2 characters, then choose a suggestion.
        </Text>
        <Popover
          className="place-popover"
          style={{
            width: popupWidth ? Math.max(popupWidth, 280) : undefined,
          }}
          placement="bottom"
          offset={8}
          containerPadding={12}
          shouldFlip
          shouldCloseOnInteractOutside={(target) =>
            !searchGroup.current?.contains(target)
          }
        >
          <ListBox<PlaceSearchResult>
            className="place-options"
            aria-busy={searching}
            renderEmptyState={() => (
              <div className="place-empty" role="status" aria-live="polite">
                <span
                  className="place-empty-mark"
                  data-busy={searching || undefined}
                  aria-hidden="true"
                >
                  <Icon
                    name={searching ? "refresh" : "pin"}
                    size="md"
                    className={searching ? "place-leading-spin" : undefined}
                  />
                </span>
                <div className="place-empty-copy">
                  <p className="place-empty-title">{empty.title}</p>
                  <p className="place-empty-hint">{empty.hint}</p>
                </div>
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
                  data-kind={kind}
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
                    <span className="place-option-check" aria-hidden="true">
                      <Icon name="check" size="sm" />
                    </span>
                  </div>
                </ListBoxItem>
              )
            }}
          </ListBox>
          <PlaceCredits html={searchCredits} />
        </Popover>
      </ComboBox>
      <div className="max-md:hidden">
        <PlaceCredits html={selectedCredits} />
      </div>
    </>
  )
}
