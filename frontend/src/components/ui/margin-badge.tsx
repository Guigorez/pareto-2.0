import type React from "react"

import { TagBadge } from "@/components/ui/tag-badge"
import { cn } from "@/lib/utils"

function getMarginColor(value: number) {
  if (value >= 15) {
    return "#10b981"
  }

  if (value > 0) {
    return "#3b82f6"
  }

  return "#f43f5e"
}

export interface MarginBadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  value: number
  decimals?: number
  suffix?: string
}

/** Shared performance treatment for percentage margin indicators. */
export function MarginBadge({ value, decimals = 1, suffix = "%", children, className, ...props }: MarginBadgeProps) {
  return (
    <TagBadge
      data-slot="margin-badge"
      color={getMarginColor(value)}
      className={cn("font-mono tabular-nums hover:bg-card/90", className)}
      {...props}
    >
      {children ?? `${value.toFixed(decimals)}${suffix}`}
    </TagBadge>
  )
}
