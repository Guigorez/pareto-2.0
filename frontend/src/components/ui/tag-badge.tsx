import { BareButton } from "@/components/ui/button"
import type React from "react"

import { cn } from "@/lib/utils"

const TAG_BADGE_BASE_CLASS =
  "inline-flex h-5 items-center justify-center gap-1.5 rounded-full border bg-card px-2 font-sans text-[10px] font-medium leading-none text-foreground whitespace-nowrap shrink-0 transition-colors"

function getTagStyle(color: string | null | undefined, style?: React.CSSProperties): React.CSSProperties | undefined {
  if (!color && !style) return undefined

  return {
    ...(color
      ? {
          borderColor: color,
          color,
          backgroundColor: `color-mix(in srgb, ${color} 9%, transparent)`,
        }
      : {}),
    ...style,
  }
}

export interface TagBadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  color?: string | null
}

export interface TagBadgeButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color"> {
  color?: string | null
}

/** Shared visual language for user-defined tags across the application. */
export function TagBadge({ color, className, style, ...props }: TagBadgeProps) {
  return (
    <span
      data-slot="tag-badge"
      className={cn(className, TAG_BADGE_BASE_CLASS)}
      style={getTagStyle(color, style)}
      {...props}
    />
  )
}

/** Interactive counterpart that keeps the exact same tag treatment. */
export function TagBadgeButton({ color, className, style, type = "button", ...props }: TagBadgeButtonProps) {
  return (
    <BareButton
      data-slot="tag-badge-button"
      type={type}
      className={cn(
        "cursor-pointer text-left disabled:cursor-not-allowed disabled:opacity-60",
        className,
        TAG_BADGE_BASE_CLASS,
      )}
      style={getTagStyle(color, style)}
      {...props}
    />
  )
}
