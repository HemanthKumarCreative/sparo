import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      emphasis: {
        solid: "bg-[var(--color-primary)] text-[var(--color-surface)] hover:bg-[var(--color-primary-hover)]",
        outline:
          "border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-primary)] hover:bg-[var(--color-background)]",
        ghost:
          "bg-transparent text-[var(--color-muted)] hover:bg-[var(--color-background)]",
      },
      intent: {
        brand: "",
        neutral: "",
        danger: "",
      },
    },
    compoundVariants: [
      {
        emphasis: "solid",
        intent: "danger",
        class:
          "bg-[var(--color-danger)] text-[var(--color-surface)] hover:bg-[var(--color-ink)]",
      },
      {
        emphasis: "outline",
        intent: "danger",
        class:
          "border-[var(--color-danger)] bg-transparent text-[var(--color-danger)] hover:bg-[var(--error-surface)]",
      },
      {
        emphasis: "ghost",
        intent: "danger",
        class:
          "bg-transparent text-[var(--color-danger)] hover:bg-[var(--error-surface)]",
      },
    ],
    defaultVariants: { emphasis: "solid", intent: "brand" },
  },
);

export function ShadcnButton({
  className,
  emphasis,
  intent,
  asChild = false,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ emphasis, intent }), className)}
      {...props}
    />
  );
}

export { buttonVariants };
