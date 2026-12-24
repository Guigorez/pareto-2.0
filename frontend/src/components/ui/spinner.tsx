import * as React from "react"
import { Loader2 } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const spinnerVariants = cva("animate-spin shrink-0 motion-reduce:animate-none", {
  variants: {
    size: {
      xs: "size-3",         // 12px - tags, micro badges, botões xs
      sm: "size-3.5",       // 14px - botões action, inputs
      default: "size-4",   // 16px - botões normais, cards
      md: "size-5",        // 20px - painéis intermediários
      lg: "size-7",        // 28px - loading central de página
      xl: "size-9",        // 36px - hero spinners
    },
    variant: {
      default: "text-muted-foreground",
      muted: "text-muted-foreground",
      neutral: "text-muted-foreground",
      primary: "text-primary",
      current: "text-current",
      inverted: "text-primary-foreground",
      success: "text-emerald-600 dark:text-emerald-400",
      warning: "text-amber-600 dark:text-amber-400",
      danger: "text-rose-600 dark:text-rose-400",
      info: "text-blue-600 dark:text-blue-400",
    },
  },
  defaultVariants: {
    size: "default",
    variant: "default",
  },
})

export interface SpinnerProps
  extends Omit<React.ComponentProps<typeof Loader2>, "size" | "color">,
    VariantProps<typeof spinnerVariants> {
  label?: string
  color?: VariantProps<typeof spinnerVariants>["variant"]
}

function Spinner({
  className,
  size = "default",
  variant = "default",
  color,
  label = "Carregando...",
  style,
  ...props
}: SpinnerProps) {
  const resolvedVariant = color || variant || "default"
  return (
    <span className="inline-flex items-center justify-center" role="status" aria-label={label}>
      <Loader2
        data-slot="spinner"
        data-size={size}
        data-variant={resolvedVariant}
        className={cn(spinnerVariants({ size, variant: resolvedVariant }), className)}
        aria-hidden="true"
        style={{
          animationDuration: "0.85s",
          animationTimingFunction: "cubic-bezier(0.55, 0.05, 0.35, 0.95)",
          ...style,
        }}
        {...props}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export { Spinner, spinnerVariants }
