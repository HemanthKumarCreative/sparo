import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Alert({
  className,
  error = false,
  ...props
}: ComponentProps<"div"> & { error?: boolean }) {
  return (
    <div
      className={cn(
        "text-sm leading-relaxed",
        error ? "text-[var(--color-danger)]" : "text-[var(--color-muted)]",
        className,
      )}
      {...props}
    />
  );
}
