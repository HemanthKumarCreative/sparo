import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Native dialog so Escape, focus entry, and focus restore stay with the platform. */
export function Dialog({ className, ...props }: ComponentProps<"dialog">) {
  return (
    <dialog
      className={cn(
        "w-[min(100%,32rem)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-[var(--color-ink)] shadow-lg",
        className,
      )}
      {...props}
    />
  );
}
