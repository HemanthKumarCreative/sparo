import { forwardRef, type ComponentProps } from "react"
import { cn } from "@/lib/utils"

export const Input = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          "min-h-control-height w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-base text-ink outline-none transition-colors duration-200 placeholder:text-muted/70 focus-visible:border-focus",
          className,
        )}
        {...props}
      />
    )
  },
)

Input.displayName = "Input"
