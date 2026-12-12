"use client"

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Phone-first shell on every viewport.
 * Wide screens center a mobile-width column; container queries + transform
 * keep layout and position:fixed chrome inside that column.
 */
export const DeviceGate = ({ children }: { children: ReactNode }) => {
  return (
    <div
      className={cn(
        "min-h-[100dvh] bg-background",
        "min-[800px]:bg-[color-mix(in_srgb,var(--color-ink)_6%,var(--color-background))]",
      )}
    >
      <div
        className={cn(
          "app-phone relative mx-auto flex h-[100dvh] w-full max-w-[27rem] flex-col overflow-x-clip overflow-y-hidden",
          "@container/app-phone",
          /* Containing block so position:fixed chrome stays inside the phone column. */
          "transform-gpu",
          "[--spacing-page-max:100%]",
          "min-[800px]:border-x min-[800px]:border-border",
          "min-[800px]:bg-background",
          "min-[800px]:shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-ink)_4%,transparent),0_18px_48px_color-mix(in_srgb,var(--color-ink)_12%,transparent)]",
        )}
      >
        {children}
      </div>
    </div>
  )
}
