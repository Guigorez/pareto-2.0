"use client"

import React from "react"
import { ChevronsUpDown, ChevronUp } from "lucide-react"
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
  const ease = "duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none"

  return (
    <span
      data-slot="sort-arrow"
      data-active={active || undefined}
      data-direction={active ? direction : undefined}
      className={cn(
        "relative inline-flex size-3 items-center justify-center shrink-0 transition-colors",
        ease,
        active ? "text-foreground" : "text-muted-foreground/60 group-hover:text-foreground",
        className
      )}
    >
      <ChevronsUpDown
        aria-hidden="true"
        className={cn(
          "absolute inset-0 m-auto w-3 h-3 transition-[opacity,transform]",
          ease,
          active ? "opacity-0 scale-75" : "opacity-100 scale-100",
          iconClassName
        )}
      />
      <ChevronUp
        aria-hidden="true"
        className={cn(
          "absolute inset-0 m-auto w-3 h-3 stroke-[2.5] transition-[opacity,transform]",
          ease,
          active
            ? direction === "desc"
              ? "opacity-100 scale-100 rotate-180"
              : "opacity-100 scale-100 rotate-0"
            : "opacity-0 scale-75 rotate-0",
          iconClassName
        )}
      />
    </span>
  )
}
