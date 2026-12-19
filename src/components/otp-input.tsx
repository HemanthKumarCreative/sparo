"use client"
import { forwardRef, useState, type ChangeEvent, type SyntheticEvent } from "react"
import { cn } from "@/lib/utils"

export const OTP_LENGTH = 6

type OtpInputProps = {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  length?: number
}

/**
 * Segmented one-time-code entry. A single real input sits over the visual
 * boxes so paste, SMS autofill (`one-time-code`) and screen readers all work
 * like a normal text field.
 */
export const OtpInput = forwardRef<HTMLInputElement, OtpInputProps>(
  (
    {
      id,
      value,
      onChange,
      disabled,
      invalid,
      describedBy,
      length = OTP_LENGTH,
    },
    ref,
  ) => {
    const [focused, setFocused] = useState(false)
    const activeIndex = Math.min(value.length, length - 1)

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.target.value.replace(/\D/g, "").slice(0, length))
    }

    // Keep the caret at the end so the highlighted box always matches the next digit.
    const handleSelect = (event: SyntheticEvent<HTMLInputElement>) => {
      const end = event.currentTarget.value.length
      event.currentTarget.setSelectionRange(end, end)
    }

    return (
      <div className="relative">
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          {Array.from({ length }, (_, index) => {
            const isActive = focused && !disabled && index === activeIndex
            return (
              <span
                key={index}
                className={cn(
                  "grid h-14 place-items-center rounded-[var(--radius-control)] border border-border bg-surface font-display text-[1.5rem] font-semibold text-ink transition-[border-color,box-shadow] duration-[var(--motion-fast)]",
                  isActive &&
                    "border-primary shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-focus)_22%,transparent)]",
                  invalid && "border-[var(--color-danger)]",
                  invalid &&
                    isActive &&
                    "shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-danger)_22%,transparent)]",
                  disabled && "opacity-65",
                )}
              >
                {value[index] ?? ""}
              </span>
            )
          })}
        </div>
        <input
          ref={ref}
          id={id}
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="done"
          pattern="\d*"
          maxLength={length}
          value={value}
          disabled={disabled}
          aria-label={`${length}-digit SMS code`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none selection:bg-transparent disabled:cursor-not-allowed"
          onChange={handleChange}
          onSelect={handleSelect}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </div>
    )
  },
)

OtpInput.displayName = "OtpInput"
