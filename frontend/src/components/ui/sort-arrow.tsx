"use client"

import React from "react"
import { ChevronsUpDown, ChevronUp, ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

export interface SortArrowProps {
  active?: boolean
  direction?: "asc" | "desc"
  className?: string
  iconClassName?: string
}

export function SortArrow({
  active = false,
  direction = "asc",
  className,
  iconClassName,
}: SortArrowProps) {
  if (active) {
    return (
      <span
        data-slot="sort-arrow"
        className={cn("inline-flex size-3 items-center justify-center shrink-0 text-foreground", className)}
      >
        {direction === "asc" ? (
          <ChevronUp className={cn("w-3 h-3 stroke-[2.5]", iconClassName)} />
        ) : (
          <ChevronDown className={cn("w-3 h-3 stroke-[2.5]", iconClassName)} />
        )}
      </span>
    )
  }

  return (
    <span
      data-slot="sort-arrow"
      className={cn("inline-flex size-3 items-center justify-center shrink-0 text-muted-foreground/60 group-hover:text-foreground transition-colors", className)}
    >
      <ChevronsUpDown className={cn("w-3 h-3", iconClassName)} />
    </span>
  )
}
