"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { FolderOpen } from "lucide-react"

import { cn } from "@/lib/utils"

const emptyStateVariants = cva(
  "flex flex-col items-center justify-center text-center w-full select-none",
  {
    variants: {
      size: {
        default: "p-8 sm:p-12 gap-3",
        sm: "p-6 sm:p-8 gap-2.5",
        compact: "p-4 sm:p-6 gap-2",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

const iconWrapperVariants = cva(
  "rounded-full flex items-center justify-center border border-border/60 bg-muted/40 text-muted-foreground",
  {
    variants: {
      size: {
        default: "size-12 [&>svg]:size-6",
        sm: "size-10 [&>svg]:size-5",
        compact: "size-8 [&>svg]:size-4",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

export interface EmptyStateProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof emptyStateVariants> {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
}

function EmptyState({
  className,
  size = "default",
  icon,
  title,
  description,
  action,
  ...props
}: EmptyStateProps) {
  const resolvedIcon = icon ?? <FolderOpen />

  return (
    <div
      data-slot="empty-state"
      role="status"
      className={cn(emptyStateVariants({ size }), className)}
      {...props}
    >
      <div className={cn(iconWrapperVariants({ size }))} aria-hidden="true">
        {resolvedIcon}
      </div>

      <div className="space-y-1 max-w-sm">
        <h4
          className={cn(
            "font-semibold text-foreground tracking-tight leading-tight",
            size === "compact" ? "text-xs" : size === "sm" ? "text-sm" : "text-base"
          )}
        >
          {title}
        </h4>
        {description && (
          <p
            className={cn(
              "text-muted-foreground font-normal leading-relaxed",
              size === "compact" ? "text-[11px]" : "text-xs"
            )}
          >
            {description}
          </p>
        )}
      </div>

      {action && <div className="mt-1 flex items-center justify-center gap-2">{action}</div>}
    </div>
  )
}

export { EmptyState, emptyStateVariants }
