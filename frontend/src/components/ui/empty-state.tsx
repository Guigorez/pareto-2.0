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
      <div
        className={cn(
          iconWrapperVariants({ size }),
          "animate-enter-smooth shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_1px_2px_rgba(24,20,38,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.2)] motion-reduce:animate-none"
        )}
        aria-hidden="true"
      >
        {resolvedIcon}
      </div>

      <div className="animate-enter-smooth space-y-1 max-w-sm [animation-delay:70ms] motion-reduce:animate-none">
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
              size === "compact" ? "text-xs" : "text-sm"
            )}
          >
            {description}
          </p>
        )}
      </div>

      {action && (
        <div className="animate-enter-smooth mt-1 flex items-center justify-center gap-2 [animation-delay:140ms] motion-reduce:animate-none">
          {action}
        </div>
      )}
    </div>
  )
}

export { EmptyState, emptyStateVariants }
