"use client"

import { Icon } from "./workspace-ui"

/**
 * Brand mark: Lucide CarFront via shared Icon — ride / vehicle, readable at small sizes.
 * https://lucide.dev/icons/car-front
 */
export const BrandMark = ({ className = "" }: { className?: string }) => (
  <span
    className={`inline-grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-on-primary ${className}`}
    aria-hidden="true"
  >
    <Icon name="car" size="md" className="text-on-primary" />
  </span>
)
