import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "relative overflow-hidden rounded-md bg-muted/60 dark:bg-muted/40",
        "after:pointer-events-none after:absolute after:inset-0 after:animate-shimmer after:bg-gradient-to-r after:from-transparent after:via-white/35 dark:after:via-white/[0.09] after:to-transparent",
        "[--animate-shimmer:shimmer_1.9s_var(--ease-pareto-in-out)_infinite] after:will-change-transform",
        "motion-reduce:after:animate-none motion-reduce:after:hidden",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
