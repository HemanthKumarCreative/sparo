import { CarFront } from "lucide-react"
import { ICON_SIZE, ICON_STROKE } from "../lib/icons"

export const BRAND_NAME = "Sparo"
export const BRAND_TAGLINE = "Share a Spare, Save Every Mile"
export const BRAND_PITCH =
  "Heading out from the same spot? Sparo matches commuters starting at the same point with spare seats heading toward their drop-off—cutting fuel waste, traffic, and daily travel costs in one shared ride."

/**
 * Brand mark: Lucide CarFront (ISC) — ride / vehicle, readable at small sizes.
 * https://lucide.dev/icons/car-front
 */
export const BrandMark = ({ className = "" }: { className?: string }) => {
  return (
    <span
      className={`inline-grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-on-primary ${className}`}
      aria-hidden="true"
    >
      <CarFront
        size={ICON_SIZE.md}
        strokeWidth={ICON_STROKE}
        className="text-on-primary"
        aria-hidden="true"
      />
    </span>
  )
}
