"use client"

import * as React from "react"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export interface SegmentedItem<T extends string = string> {
  id: T
  label: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  badge?: React.ReactNode
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string = string> {
  items: readonly SegmentedItem<T>[] | SegmentedItem<T>[]
  value: T
  onChange: (value: T) => void
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
  itemClassName?: string
  layoutId?: string
  disabled?: boolean
  fullWidth?: boolean
}

const sizeStyles = {
  xs: {
    container: "h-7 p-0.5 rounded-lg text-[11px] gap-0.5",
    item: "px-2 py-0.5 rounded-md text-[11px] gap-1",
    icon: "size-3",
  },
  sm: {
    container: "p-1 rounded-lg text-xs gap-1",
    item: "px-2.5 py-1 rounded-md text-xs gap-1.5 md:h-7.5",
    icon: "size-3.5",
  },
  md: {
    container: "p-1 rounded-lg text-xs gap-1",
    item: "px-3 py-1.5 rounded-md text-xs gap-2 md:h-8",
    icon: "size-3.5",
  },
  lg: {
    container: "p-1.5 rounded-xl text-sm gap-1.5",
    item: "px-4 py-2 rounded-lg text-sm gap-2",
    icon: "size-4",
  },
}

export function SegmentedControl<T extends string = string>({
  items,
  value,
  onChange,
  size = "sm",
  className,
  itemClassName,
  layoutId,
  disabled = false,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const generatedId = React.useId()
  const activeLayoutId = layoutId || `segmented-pill-${generatedId}`
  const shouldReduceMotion = useReducedMotion()
  const currentSize = sizeStyles[size] || sizeStyles.sm

  return (
    <div
      role="tablist"
      data-slot="segmented-control"
      data-size={size}
      aria-orientation="horizontal"
      className={cn(
        "inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-1 text-muted-foreground select-none relative shadow-2xs",
        fullWidth ? "w-full" : "w-fit",
        disabled && "opacity-50 pointer-events-none",
        currentSize.container,
        className
      )}
    >
      {items.map((item) => {
        const isSelected = value === item.id
        const isItemDisabled = disabled || item.disabled
        const Icon = item.icon

        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isSelected}
            disabled={isItemDisabled}
            onClick={() => {
              if (!isItemDisabled && value !== item.id) {
                onChange(item.id)
              }
            }}
            className={cn(
              "relative z-10 inline-flex items-center justify-center font-medium transition-colors cursor-pointer outline-hidden whitespace-nowrap rounded-md",
              fullWidth && "flex-1",
              isSelected
                ? "text-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground",
              isItemDisabled && "cursor-not-allowed opacity-50",
              currentSize.item,
              itemClassName
            )}
          >
            {/* Pílula deslizante com física suave */}
            {isSelected && (
              <motion.div
                layoutId={activeLayoutId}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 450, damping: 35, mass: 0.8 }
                }
                className="absolute inset-0 z-[-1] rounded-[inherit] bg-card shadow-2xs"
              />
            )}

            {Icon && <Icon className={cn("shrink-0", currentSize.icon)} />}
            <span>{item.label}</span>
            {item.badge && (
              <span className="ml-1 inline-flex items-center justify-center">
                {item.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
