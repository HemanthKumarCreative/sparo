"use client"

import { useMemo } from "react"
import {
  Button, ListBox, ListBoxItem, ListLayout, Popover, Select, SelectValue, Virtualizer,
} from "react-aria-components"
import { availableTimeZones } from "../lib/time-zone"
import { Icon } from "./icon"
import { selectTriggerClasses } from "./ui/select"

export function TimeZonePicker({ zone, disabled, invalid, onChange }: {
  zone: string
  disabled: boolean
  invalid: boolean
  onChange: (zone: string) => void
}) {
  const items = useMemo(() => availableTimeZones(zone).map(id => ({
    id, label: id.replaceAll("_", " "),
  })), [zone])

  // The IANA list contains over 400 zones. Keep typeahead and the full
  // accessible collection, and only mount the visible rows.
  return (
    <Select
      aria-label="Pickup timezone"
      aria-describedby="trip-timeZone-help"
      value={zone}
      isDisabled={disabled}
      isInvalid={invalid}
      onChange={key => { if (typeof key === "string") onChange(key) }}
    >
      <Button
        id="trip-timeZone" data-slot="select-trigger" data-size="default"
        className={selectTriggerClasses}
        aria-invalid={invalid}
      >
        <SelectValue data-slot="select-value">{({ selectedText }) => selectedText}</SelectValue>
        <span className="opacity-70"><Icon name="chevronDown" size="md" /></span>
      </Button>
      <Popover
        offset={4}
        className="w-(--trigger-width) overflow-hidden rounded-[var(--radius-control)] border border-border bg-surface text-ink shadow-[0_8px_24px_rgb(15_23_42/0.12)]"
      >
        <Virtualizer layout={ListLayout} layoutOptions={{ estimatedRowHeight: 48 }}>
          <ListBox
            items={items}
            className="max-h-[min(20rem,var(--available-height))] overflow-auto p-1 outline-none"
          >
            {item => (
              <ListBoxItem
                id={item.id} textValue={item.label}
                className="relative flex min-h-12 cursor-pointer items-center rounded-[calc(var(--radius-control)-0.125rem)] py-3 pr-10 pl-3 text-base whitespace-normal text-ink outline-none select-none wrap-anywhere data-[focused]:bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface))] data-[selected]:font-semibold"
              >
                {item.label}
                {item.id === zone && <span className="absolute right-3 text-primary"><Icon name="check" size="sm" /></span>}
              </ListBoxItem>
            )}
          </ListBox>
        </Virtualizer>
      </Popover>
    </Select>
  )
}
