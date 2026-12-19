import { CarFront } from "lucide-react"
import { ICON_SIZE, ICON_STROKE } from "../lib/icons"

// The client error page loads this glyph without importing the rider icon registry.
export const BrandMark = ({ className = "" }: { className?: string }) => (
  <span
    className={`inline-grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-on-primary ${className}`}
    aria-hidden="true"
  >
    <CarFront
      className="icon text-on-primary"
      size={ICON_SIZE.md}
      strokeWidth={ICON_STROKE}
      aria-hidden="true"
    />
  </span>
)
