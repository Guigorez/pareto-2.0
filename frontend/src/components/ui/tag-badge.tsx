import { BareButton } from "@/components/ui/button"
import type React from "react"

import { cn } from "@/lib/utils"

const TAG_BADGE_BASE_CLASS =
  "inline-flex h-5 items-center justify-center gap-1.5 rounded-full border bg-card px-2 font-sans text-[10px] font-medium leading-none text-foreground whitespace-nowrap shrink-0 transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none [&_svg]:transition-transform [&_svg]:duration-200 [&_svg]:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:[&_svg]:transition-none"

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
      className={cn(TAG_BADGE_BASE_CLASS, className)}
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
        TAG_BADGE_BASE_CLASS,
        "cursor-pointer text-left shadow-none hover:-translate-y-px hover:shadow-xs active:translate-y-0 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100 motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100",
        className,
      )}
      style={getTagStyle(color, style)}
      {...props}
    />
  )
}
