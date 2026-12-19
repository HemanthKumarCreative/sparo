"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
import { Icon } from "../icon"

const Select = ({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) => (
  <SelectPrimitive.Root data-slot="select" {...props} />
)

const SelectGroup = ({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) => (
  <SelectPrimitive.Group data-slot="select-group" {...props} />
)

const SelectValue = ({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) => (
  <SelectPrimitive.Value data-slot="select-value" {...props} />
)

export const selectTriggerClasses = cn(
  "flex w-full min-w-0 items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3.5 text-base font-normal text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[var(--motion-fast)] ease-[var(--ease-standard)]",
  "hover:border-[color-mix(in_srgb,var(--color-primary)_55%,var(--color-border))]",
  "focus-visible:border-focus focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-focus)_22%,transparent)]",
  "disabled:cursor-not-allowed disabled:bg-[var(--surface-soft)] disabled:text-muted disabled:opacity-80",
  "aria-invalid:border-danger aria-invalid:shadow-none",
  "data-[placeholder]:text-muted",
  "data-[size=default]:min-h-control-height data-[size=sm]:min-h-10",
  "py-2 text-left *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:whitespace-normal *:data-[slot=select-value]:wrap-anywhere",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5 [&_svg:not([class*='text-'])]:text-muted",
)

const SelectTrigger = ({
  className,
  size = "default",
  children,
  ref,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default"
}) => (
  <SelectPrimitive.Trigger
    ref={ref}
    data-slot="select-trigger"
    data-size={size}
    className={cn(
      selectTriggerClasses,
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon className="opacity-70">
      <Icon name="chevronDown" size="md" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
)

const SelectContent = ({
  className,
  children,
  position = "popper",
  align = "start",
  portalled = true,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & { portalled?: boolean }) => {
  // Body portals are inert behind a native modal dialog.
  const Wrapper = portalled ? SelectPrimitive.Portal : React.Fragment
  return (
    <Wrapper>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "relative z-50 max-h-(--radix-select-content-available-height) max-w-(--radix-select-content-available-width) min-w-[8rem] origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-[var(--radius-control)] border border-border bg-surface text-ink shadow-[0_8px_24px_rgb(15_23_42/0.12)]",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1",
          className,
        )}
        collisionPadding={8}
        position={position}
        align={align}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "p-1",
            position === "popper" &&
              "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)] scroll-my-1",
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </Wrapper>
  )
}

const SelectLabel = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) => (
  <SelectPrimitive.Label
    data-slot="select-label"
    className={cn("px-3 py-2 text-xs font-semibold text-muted", className)}
    {...props}
  />
)

const SelectItem = ({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) => (
  <SelectPrimitive.Item
    data-slot="select-item"
    className={cn(
      "relative flex w-full cursor-pointer items-center gap-2 rounded-[calc(var(--radius-control)-0.125rem)] py-3 pr-10 pl-3 text-base text-ink outline-none select-none",
      "min-h-12 whitespace-normal wrap-anywhere",
      "focus:bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface))] focus:text-ink",
      "data-[highlighted]:bg-[color-mix(in_srgb,var(--color-primary)_10%,var(--color-surface))] data-[highlighted]:text-ink",
      "data-[state=checked]:font-semibold",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      "[&_svg]:pointer-events-none [&_svg]:shrink-0",
      className,
    )}
    {...props}
  >
    <span
      data-slot="select-item-indicator"
      className="absolute right-3 flex size-5 items-center justify-center text-primary"
    >
      <SelectPrimitive.ItemIndicator>
        <Icon name="check" size="sm" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
)

const SelectSeparator = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) => (
  <SelectPrimitive.Separator
    data-slot="select-separator"
    className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
    {...props}
  />
)

const SelectScrollUpButton = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) => (
  <SelectPrimitive.ScrollUpButton
    data-slot="select-scroll-up-button"
    className={cn(
      "flex cursor-default items-center justify-center py-2 text-muted",
      className,
    )}
    {...props}
  >
    <Icon name="chevronUp" size="sm" />
  </SelectPrimitive.ScrollUpButton>
)

const SelectScrollDownButton = ({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) => (
  <SelectPrimitive.ScrollDownButton
    data-slot="select-scroll-down-button"
    className={cn(
      "flex cursor-default items-center justify-center py-2 text-muted",
      className,
    )}
    {...props}
  >
    <Icon name="chevronDown" size="sm" />
  </SelectPrimitive.ScrollDownButton>
)

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
