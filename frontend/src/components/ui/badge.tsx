import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex h-5 items-center justify-center rounded-full border border-transparent px-2 font-sans text-[10px] leading-none font-medium w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1.5 [&>svg]:pointer-events-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 overflow-hidden select-none",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a&]:hover:bg-primary/90",
        secondary:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20 [a&]:hover:bg-zinc-500/20",
        neutral:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20 [a&]:hover:bg-zinc-500/20",
        zinc:
          "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20 [a&]:hover:bg-zinc-500/20",
        indigo:
          "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20 [a&]:hover:bg-indigo-500/20",
        emerald:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 [a&]:hover:bg-emerald-500/20",
        amber:
          "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20 [a&]:hover:bg-amber-500/20",
        rose:
          "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20 [a&]:hover:bg-rose-500/20",
        success:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 [a&]:hover:bg-emerald-500/20",
        destructive:
          "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20 [a&]:hover:bg-rose-500/20",
        danger:
          "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20 [a&]:hover:bg-rose-500/20",
        warning:
          "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20 [a&]:hover:bg-amber-500/20",
        info:
          "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20 [a&]:hover:bg-indigo-500/20",
        outline:
          "border-zinc-200/80 dark:border-zinc-800/80 text-zinc-950 dark:text-zinc-50 bg-white dark:bg-[#131316] [a&]:hover:bg-zinc-50 dark:[a&]:hover:bg-zinc-900/60",
        ghost: "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 [a&]:hover:text-zinc-900 dark:[a&]:hover:text-zinc-100",
        link: "text-zinc-900 dark:text-zinc-100 underline-offset-4 [a&]:hover:underline",
      },
      size: {
        default: "h-6 px-2.5 text-xs",
        sm: "h-5 px-2 text-[11px]",
        xs: "h-4 px-1.5 text-[10px] gap-1",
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
  secondary: "bg-zinc-500",
  neutral: "bg-zinc-500",
  zinc: "bg-zinc-500",
  indigo: "bg-indigo-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  success: "bg-emerald-500",
  destructive: "bg-rose-500",
  danger: "bg-rose-500",
  warning: "bg-amber-500",
  info: "bg-indigo-500",
  outline: "bg-zinc-950 dark:bg-zinc-50",
  ghost: "bg-zinc-500",
  link: "bg-zinc-950 dark:bg-zinc-50",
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
            "size-1.5 rounded-full shrink-0",
            dotColor,
            pulse && "animate-pulse motion-reduce:animate-none"
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </Comp>
  )
}

export { Badge, badgeVariants }
