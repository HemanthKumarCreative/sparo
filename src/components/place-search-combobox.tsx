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
        <Label className="sr-only">Search {label}</Label>
        <Group className="place-input-group" ref={searchGroup}>
          <span className="place-leading" aria-hidden="true">
            <Icon name="search" size="md" />
          </span>
          <Input
            ref={searchInput}
            maxLength={200}
            autoComplete="off"
            enterKeyHint="search"
            placeholder={
              label === "pickup"
                ? "Search pickup"
                : "Where do you want to go?"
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
          offset={6}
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
              <div className="place-empty">
                <Icon name="pin" size="md" />
                <p>
                  {searching
                    ? "Searching…"
                    : searchError ||
                      (query.trim().length < 2
                        ? "Type at least 2 characters."
                        : "No matches. Try another name.")}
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
                    <Icon name="pin" size="sm" />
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
      <div className="max-md:hidden">
        <PlaceCredits html={selectedCredits} />
      </div>
    </>
  )
}
