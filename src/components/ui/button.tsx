import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] text-sm font-semibold transition-[border-color,transform] duration-[var(--motion-base,220ms)] disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      emphasis: {
        solid: "bg-primary text-on-primary hover:bg-primary-hover",
        outline:
          "border border-border bg-surface text-primary hover:bg-background",
        ghost: "bg-transparent text-muted hover:bg-background",
      },
      intent: {
        brand: "",
        neutral: "",
        danger: "",
      },
    },
    compoundVariants: [
      {
        emphasis: "outline",
        intent: "neutral",
        class:
          "border-border bg-surface text-ink hover:bg-background",
      },
      {
        emphasis: "solid",
        intent: "danger",
        class: "bg-danger text-on-primary hover:bg-ink",
      },
      {
        emphasis: "outline",
        intent: "danger",
        class:
          "border-danger bg-transparent text-danger hover:bg-[var(--error-surface)]",
      },
      {
        emphasis: "ghost",
        intent: "danger",
        class: "bg-transparent text-danger hover:bg-[var(--error-surface)]",
      },
    ],
    defaultVariants: { emphasis: "solid", intent: "brand" },
  },
)

export const ShadcnButton = ({
  className,
  emphasis,
  intent,
  asChild = false,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      className={cn(buttonVariants({ emphasis, intent }), className)}
      {...props}
    />
  )
}

export { buttonVariants }
