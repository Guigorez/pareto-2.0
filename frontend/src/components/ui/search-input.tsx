"use client"
import { Input } from "@/components/ui/input"
import { BareButton } from "@/components/ui/button"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion, type Transition } from "framer-motion"
import { Search, X } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const searchInputVariants = cva(
  "w-full min-w-0 rounded-lg border border-border hover:border-ring/35 aria-invalid:hover:border-destructive bg-card text-foreground transition-[border-color,background-color,color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none outline-none placeholder:text-muted-foreground/70 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/30 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      sizeVariant: {
        default: "h-10 text-xs pl-8.5 pr-8",
        sm: "h-8 text-xs pl-8 pr-7.5",
        xs: "h-7 text-[11px] pl-7 pr-6",
        lg: "h-10 text-sm pl-9 pr-9",
      },
    },
    defaultVariants: {
      sizeVariant: "default",
    },
  }
)

const iconSizeMap = {
  xs: "size-3",
  sm: "size-3.5",
  default: "size-3.5",
  lg: "size-4",
}

const iconLeftOffsetMap = {
  xs: "left-2",
  sm: "left-2.5",
  default: "left-2.5",
  lg: "left-3",
}

const actionRightOffsetMap = {
  xs: "right-1.5",
  sm: "right-2",
  default: "right-2",
  lg: "right-2.5",
}

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">,
    VariantProps<typeof searchInputVariants> {
  size?: "default" | "sm" | "xs" | "lg" | number
  onClear?: () => void
  isLoading?: boolean
  shortcut?: string
  wrapperClassName?: string
}

const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      className,
      wrapperClassName,
      sizeVariant,
      size,
      onClear,
      isLoading = false,
      shortcut,
      value,
      onChange,
      disabled,
      placeholder = "Buscar...",
      ...props
    },
    ref
  ) => {
    const hasValue = value !== undefined && value !== null && String(value).length > 0
    const isVariantSize = typeof size === "string" && ["default", "sm", "xs", "lg"].includes(size)
    const resolvedSize = sizeVariant || (isVariantSize ? (size as "default" | "sm" | "xs" | "lg") : "default")
    const htmlSize = typeof size === "number" ? size : undefined
    const iconClass = iconSizeMap[resolvedSize] || iconSizeMap.default
    const leftOffset = iconLeftOffsetMap[resolvedSize] || iconLeftOffsetMap.default
    const rightOffset = actionRightOffsetMap[resolvedSize] || actionRightOffsetMap.default
    const shouldReduceMotion = useReducedMotion()
    const actionTransition: Transition = shouldReduceMotion
      ? { duration: 0 }
      : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }
    const actionMotionProps = shouldReduceMotion
      ? { initial: false, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 } }
      : {
          initial: { opacity: 0, scale: 0.8 },
          animate: { opacity: 1, scale: 1 },
          exit: { opacity: 0, scale: 0.8 },
        }

    return (
      <div
        data-slot="search-input-wrapper"
        className={cn("group/search relative flex items-center w-full min-w-0", wrapperClassName)}
      >
        <span
          className={cn(
            "absolute pointer-events-none text-muted-foreground flex items-center justify-center transition-[color,transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within/search:text-foreground group-focus-within/search:scale-105 motion-reduce:transition-none motion-reduce:scale-100",
            leftOffset
          )}
          aria-hidden="true"
        >
          <Search className={iconClass} />
        </span>

        <Input
          ref={ref}
          type="search"
          role="searchbox"
          data-slot="search-input"
          data-size={resolvedSize}
          value={value}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(searchInputVariants({ sizeVariant: resolvedSize }), className)}
          {...props}
        />

        <div className={cn("absolute flex items-center gap-1", rightOffset)}>
          <AnimatePresence initial={false} mode="popLayout">
            {isLoading ? (
              <motion.span
                key="loading"
                {...actionMotionProps}
                transition={actionTransition}
                className="inline-flex items-center justify-center will-change-transform"
              >
                <Spinner size={resolvedSize === "xs" ? "xs" : "sm"} color="muted" />
              </motion.span>
            ) : hasValue && onClear ? (
              <motion.span
                key="clear"
                {...actionMotionProps}
                transition={actionTransition}
                whileTap={shouldReduceMotion || disabled ? undefined : { scale: 0.86 }}
                className="inline-flex items-center justify-center will-change-transform"
              >
                <BareButton
                  type="button"
                  onClick={onClear}
                  disabled={disabled}
                  aria-label="Limpar busca"
                  className="text-muted-foreground hover:text-foreground hover:bg-muted/70 cursor-pointer rounded-sm p-0.5 transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:transition-none"
                >
                  <X className={iconClass} aria-hidden="true" />
                </BareButton>
              </motion.span>
            ) : shortcut ? (
              <motion.span
                key="shortcut"
                {...actionMotionProps}
                transition={actionTransition}
                className="inline-flex items-center will-change-transform"
              >
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-muted-foreground bg-muted/60 border border-border/80 rounded select-none pointer-events-none">
                  {shortcut}
                </kbd>
              </motion.span>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    )
  }
)

SearchInput.displayName = "SearchInput"

export { SearchInput, searchInputVariants }
