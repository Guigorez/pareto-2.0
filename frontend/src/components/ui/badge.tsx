import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border border-transparent font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1.5 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[color,box-shadow] overflow-hidden select-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-muted/50 text-muted-foreground border-border [a&]:hover:bg-muted/70",
        neutral:
          "bg-muted/40 text-muted-foreground border-border [a&]:hover:bg-muted/60",
        success:
          "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 [a&]:hover:bg-emerald-500/20",
        destructive:
          "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 [a&]:hover:bg-rose-500/20",
        danger:
          "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 [a&]:hover:bg-rose-500/20",
        warning:
          "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25 [a&]:hover:bg-amber-500/20",
        info:
          "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20 [a&]:hover:bg-blue-500/20",
        outline:
          "border-border text-foreground bg-card shadow-2xs [a&]:hover:bg-muted/40",
        ghost: "hover:bg-muted text-muted-foreground [a&]:hover:text-foreground",
        link: "text-foreground underline-offset-4 [a&]:hover:underline",
      },
      size: {
        default: "px-2 py-0.5 text-xs",
        sm: "px-2 py-0.5 text-[11px]",
        xs: "px-1.5 py-0.5 text-[10px] font-mono leading-none tracking-tight",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const dotColorMap: Record<string, string> = {
  default: "bg-primary-foreground",
  secondary: "bg-muted-foreground",
  neutral: "bg-muted-foreground",
  success: "bg-emerald-500",
  destructive: "bg-rose-500",
  danger: "bg-rose-500",
  warning: "bg-amber-500",
  info: "bg-blue-500",
  outline: "bg-foreground",
  ghost: "bg-muted-foreground",
  link: "bg-foreground",
}

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {
  asChild?: boolean
  dot?: boolean
  pulse?: boolean
}

function Badge({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  dot = false,
  pulse = false,
  children,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot.Root : "span"
  const currentVariant = variant || "default"
  const dotColor = dotColorMap[currentVariant] || "bg-foreground"

  return (
    <Comp
      data-slot="badge"
      data-variant={currentVariant}
      data-size={size}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            "w-1.5 h-1.5 rounded-full shrink-0",
            dotColor,
            pulse && "animate-pulse"
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </Comp>
  )
}

export { Badge, badgeVariants }
