import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const progressBarVariants = cva("w-full bg-muted/60 rounded-full overflow-hidden", {
  variants: {
    size: {
      xs: "h-1",
      sm: "h-1.5",     // Padrão oficial Vendas / DESIGN_SYSTEM.md
      default: "h-1.5",
      md: "h-2",
      lg: "h-2.5",
    },
  },
  defaultVariants: {
    size: "default",
  },
})

const indicatorColorMap = {
  primary: "bg-primary",
  emerald: "bg-emerald-500",
  success: "bg-emerald-500",
  rose: "bg-rose-500",
  danger: "bg-rose-500",
  amber: "bg-amber-500",
  warning: "bg-amber-500",
  blue: "bg-blue-500",
  cyan: "bg-cyan-500",
  purple: "bg-purple-500",
  info: "bg-blue-500",
  neutral: "bg-muted-foreground",
}

export interface ProgressBarProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof progressBarVariants> {
  value: number
  max?: number
  color?: keyof typeof indicatorColorMap
  indicatorClassName?: string
}

function ProgressBar({
  value,
  max = 100,
  size = "default",
  color = "primary",
  className,
  indicatorClassName,
  ...props
}: ProgressBarProps) {
  const percentage = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0))
  const colorClass = indicatorColorMap[color] || indicatorColorMap.primary

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      data-slot="progress-bar"
      className={cn(progressBarVariants({ size }), className)}
      {...props}
    >
      <div
        className={cn(
          "relative h-full overflow-hidden rounded-full transition-[width] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] motion-reduce:transition-none",
          "after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:bg-gradient-to-r after:from-transparent after:via-white/25 after:to-transparent after:opacity-70",
          colorClass,
          indicatorClassName
        )}
        style={{ width: `${percentage}%` }}
      />
    </div>
  )
}

export { ProgressBar }
