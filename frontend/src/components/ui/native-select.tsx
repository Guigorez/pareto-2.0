import * as React from "react"

import { cn } from "@/lib/utils"

export type NativeSelectProps = React.ComponentProps<"select">

const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      data-slot="native-select"
      className={cn(
        "h-10 min-w-0 rounded-lg border border-border bg-card px-3 py-1 text-xs text-foreground shadow-none outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
