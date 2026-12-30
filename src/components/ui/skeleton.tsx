import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/utils"
import { ShadcnButton } from "./button"

type LoadingProps = {
  label: string
  children: ReactNode
  className?: string
  as?: "div" | "section" | "ul" | "dl"
  "data-step"?: string
  "data-history-only"?: boolean
}

/**
 * Holds the space of content that is still loading. Children reuse the loaded
 * layout's markup, stay out of the accessibility tree and cannot be focused.
 * Without a className the wrapper adds no box of its own.
 */
export const Loading = ({ label, children, className, as: Root = "div", ...props }: LoadingProps) => (
  <>
    <Root {...props} className={cn("skeleton-scope", className ?? "skeleton-contents")} aria-hidden="true" inert>
      {children}
    </Root>
    <span className="sr-only" role="status">{label}</span>
  </>
)

/** A bar sized by sample text, so it wraps and lines up like the real copy. */
export const SkeletonText = ({ children }: { children: string }) => (
  <i className="skeleton-text" data-text={children} aria-hidden="true" />
)

/** Sample text that only reserves space, for chips and buttons filled as a block. */
export const SkeletonFill = ({ children }: { children: string }) => (
  <i className="skeleton-fill" data-text={children} aria-hidden="true" />
)

/** Fixed copy that is already known, drawn without adding a second text node. */
export const SkeletonCopy = ({ children }: { children: string }) => (
  <i className="skeleton-copy" data-text={children} aria-hidden="true" />
)

export const SkeletonButton = ({ label = "Continue", className, emphasis = "solid" }: {
  label?: string
  className?: string
  emphasis?: "solid" | "outline" | "ghost"
}) => (
  <ShadcnButton type="button" tabIndex={-1} emphasis={emphasis} data-emphasis={emphasis} data-intent="brand"
    className={cn("button relative min-h-12 skeleton-solid", className)}>
    <span className="button-label"><SkeletonFill>{label}</SkeletonFill></span>
  </ShadcnButton>
)

export const SkeletonField = ({ label = "Field label", className }: { label?: string; className?: string }) => (
  <div className="field grid gap-2">
    <label className="text-sm font-semibold"><SkeletonText>{label}</SkeletonText></label>
    <input type="text" readOnly tabIndex={-1} className={cn("skeleton-solid", className)} />
  </div>
)

export const SkeletonIconButton = ({ className, children, emphasis = "outline", ...props }: ComponentProps<"button"> & {
  emphasis?: "outline" | "ghost"
}) => (
  <ShadcnButton type="button" emphasis={emphasis} tabIndex={-1} className={cn("button relative min-h-12", className)} data-emphasis={emphasis} data-intent="brand" {...props}>
    <span className="button-label">{children}</span>
  </ShadcnButton>
)

/** Shimmer over a map frame while its tiles load. */
export const MapSkeleton = ({ label = "Loading map…" }: { label?: string }) => (
  <div className="map-skeleton" role="status">
    <span className="sr-only">{label}</span>
  </div>
)
