"use client"
import { Input } from "@/components/ui/input"
import { BareButton } from "@/components/ui/button"

import * as React from "react"
import { Search, X } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { Spinner } from "@/components/ui/spinner"

const searchInputVariants = cva(
  "w-full min-w-0 rounded-lg border border-border bg-card text-foreground transition-colors outline-none placeholder:text-muted-foreground/70 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/30 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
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

    return (
      <div data-slot="search-input-wrapper" className={cn("relative flex items-center w-full min-w-0", wrapperClassName)}>
        <span
          className={cn(
            "absolute pointer-events-none text-muted-foreground flex items-center justify-center",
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
          {isLoading ? (
            <Spinner size={resolvedSize === "xs" ? "xs" : "sm"} color="muted" />
          ) : hasValue && onClear ? (
            <BareButton
              type="button"
              onClick={onClear}
              disabled={disabled}
              aria-label="Limpar busca"
              className="text-muted-foreground hover:text-foreground cursor-pointer rounded-sm p-0.5 transition-colors"
            >
              <X className={iconClass} />
            </BareButton>
          ) : shortcut ? (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-muted-foreground bg-muted/60 border border-border/80 rounded select-none pointer-events-none">
              {shortcut}
            </kbd>
          ) : null}
        </div>
      </div>
    )
  }
)

SearchInput.displayName = "SearchInput"

export { SearchInput, searchInputVariants }
