import * as React from "react"

import { cn } from "@/lib/utils"
import { Textarea, type TextareaProps } from "@/components/ui/textarea"

export type PromptComposerProps = React.ComponentProps<"div">

function PromptComposer({ className, ...props }: PromptComposerProps) {
  return (
    <div
      data-slot="prompt-composer"
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-colors focus-within:border-ring/70 focus-within:ring-2 focus-within:ring-ring/20",
        className
      )}
      {...props}
    />
  )
}

const PromptComposerInput = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <Textarea
      ref={ref}
      data-slot="prompt-composer-input"
      className={cn(
        "min-h-11 max-h-32 resize-none rounded-none border-0 bg-transparent px-3 py-3 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0",
        className
      )}
      {...props}
    />
  )
)
PromptComposerInput.displayName = "PromptComposerInput"

function PromptComposerToolbar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="prompt-composer-toolbar"
      className={cn(
        "flex min-h-10 items-center justify-between gap-2 border-t border-border/70 bg-muted/30 px-2 py-1.5",
        className
      )}
      {...props}
    />
  )
}

export { PromptComposer, PromptComposerInput, PromptComposerToolbar }
