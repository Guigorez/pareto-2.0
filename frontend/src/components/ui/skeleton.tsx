import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "relative overflow-hidden rounded-md bg-muted/60 dark:bg-muted/40",
        "after:pointer-events-none after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-gradient-to-r after:from-transparent after:via-white/30 dark:after:via-white/[0.08] after:to-transparent",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
