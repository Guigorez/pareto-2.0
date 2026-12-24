"use client"
import { BareButton } from "@/components/ui/button"

import * as React from "react"
import { motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"

export interface SegmentedItem<T extends string = string> {
  id: T
  label: React.ReactNode
  icon?: React.ComponentType<{ className?: string }>
  badge?: React.ReactNode
  disabled?: boolean
  title?: string
  selectedClassName?: string
  inactiveClassName?: string
  indicatorClassName?: string
  action?: React.ReactNode
  onDoubleClick?: React.MouseEventHandler<HTMLButtonElement>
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
  orientation?: "horizontal" | "vertical"
  "aria-label"?: string
}

const sizeStyles = {
  xs: {
    container: "h-7 max-sm:h-9 p-0.5 rounded-lg text-[11px] gap-0.5",
    item: "h-6 max-sm:h-8 px-2 py-0.5 rounded-md text-[11px] gap-1",
    icon: "size-3",
  },
  sm: {
    container: "h-8 max-sm:h-9 p-0.5 rounded-md text-xs gap-0",
    item: "h-7 max-sm:h-8 px-3 rounded-md text-xs gap-1.5",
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
  orientation = "horizontal",
  "aria-label": ariaLabel,
}: SegmentedControlProps<T>) {
  const generatedId = React.useId()
  const activeLayoutId = layoutId || `segmented-pill-${generatedId}`
  const shouldReduceMotion = useReducedMotion()
  const currentSize = sizeStyles[size] || sizeStyles.sm
  const hasItemActions = items.some((item) => item.action)

  return (
    <div
      role={hasItemActions ? "group" : "tablist"}
      data-slot="segmented-control"
      data-size={size}
      aria-orientation={hasItemActions ? undefined : orientation}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex items-center rounded-lg bg-zinc-100/80 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400 select-none relative",
        fullWidth ? "w-full" : "w-fit",
        disabled && "opacity-50 pointer-events-none",
        currentSize.container,
        orientation === "vertical" && "h-auto flex-col",
        className
      )}
    >
      {items.map((item) => {
        const isSelected = value === item.id
        const isItemDisabled = disabled || item.disabled
        const Icon = item.icon

        return (
          <div key={item.id} role="presentation" className={cn("group relative inline-flex min-w-0 items-center rounded-md", fullWidth && "flex-1")}>
            <BareButton
              role={hasItemActions ? "button" : "tab"}
              type="button"
              aria-selected={hasItemActions ? undefined : isSelected}
              aria-pressed={hasItemActions ? isSelected : undefined}
              disabled={isItemDisabled}
              title={item.title}
              onDoubleClick={item.onDoubleClick}
              onClick={() => {
                if (!isItemDisabled && value !== item.id) {
                  onChange(item.id)
                }
              }}
              className={cn(
                "relative z-10 inline-flex min-w-0 items-center justify-center font-medium select-none transition-[color,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40 whitespace-nowrap rounded-md",
                fullWidth && "flex-1",
                isSelected
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
                isSelected && item.selectedClassName,
                !isSelected && item.inactiveClassName,
                isItemDisabled && "cursor-not-allowed opacity-50",
                currentSize.item,
                itemClassName
              )}
            >
              {isSelected && (
                <motion.div
                  layoutId={activeLayoutId}
                  initial={false}
                  aria-hidden="true"
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 500, damping: 38, mass: 0.7 }
                  }
                  className={cn(
                    "absolute inset-0 z-[-1] rounded-[inherit] bg-white dark:bg-zinc-700 shadow-xs ring-1 ring-inset ring-zinc-200/80 dark:ring-zinc-600",
                    item.indicatorClassName
                  )}
                />
              )}

              {Icon && <Icon className={cn("shrink-0", currentSize.icon)} />}
              <span className="min-w-0 truncate">{item.label}</span>
              {item.badge && (
                <span className="ml-1 inline-flex shrink-0 items-center justify-center">
                  {item.badge}
                </span>
              )}
            </BareButton>
            {item.action ? <span className="relative z-20 inline-flex shrink-0 items-center">{item.action}</span> : null}
          </div>
        )
      })}
    </div>
  )
}
