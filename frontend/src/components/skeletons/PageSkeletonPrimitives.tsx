import type { ComponentProps, CSSProperties, ReactNode } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type ShimmerProps = ComponentProps<typeof Skeleton> & {
    /** Atraso (ms) do brilho; negativo distribui a varredura entre blocos. */
    delay?: number
    /** Duração (s) do ciclo de brilho. */
    duration?: number
}

export function Shimmer({
    className,
    delay = 0,
    duration = 2.6,
    style,
    ...props
}: ShimmerProps) {
    return (
        <Skeleton
            className={cn(
                "after:via-white/35 dark:after:via-white/[0.09]",
                "motion-safe:after:[animation-delay:var(--skeleton-shimmer-delay,0ms)]",
                "motion-safe:after:[animation-duration:var(--skeleton-shimmer-duration,2.6s)]",
                "motion-safe:after:[animation-timing-function:cubic-bezier(0.37,0,0.63,1)]",
                "motion-reduce:after:animate-none",
                className
            )}
            style={
                {
                    "--skeleton-shimmer-delay": `${delay}ms`,
                    "--skeleton-shimmer-duration": `${duration}s`,
                    ...style,
                } as CSSProperties
            }
            {...props}
        />
    )
}

export const SKELETON_ENTER = "animate-enter-smooth motion-reduce:animate-none"

export function AuroraPageSkeletonShell({
    label,
    children,
    className,
}: {
    label: string
    children: ReactNode
    className?: string
}) {
    return (
        <div
            role="status"
            aria-busy="true"
            aria-label={label}
            className={cn(
                "mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8",
                SKELETON_ENTER,
                className
            )}
        >
            {children}
        </div>
    )
}

export function SkeletonBanner({
    actions = 2,
    compact = false,
}: {
    actions?: number
    compact?: boolean
}) {
    return (
        <div
            className={cn(
                "flex flex-col justify-between gap-4 rounded-2xl border border-[var(--surface-border)] bg-[var(--card)] sm:flex-row sm:items-end",
                compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
            )}
        >
            <div className="space-y-2.5">
                <Shimmer className="h-3 w-24 rounded-full" delay={-150} />
                <Shimmer className="h-7 w-52 max-w-full rounded-lg" delay={-350} duration={2.8} />
                {!compact && (
                    <Shimmer className="h-3.5 w-80 max-w-full rounded-md" delay={-600} duration={3} />
                )}
            </div>
            {actions > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {Array.from({ length: actions }, (_, i) => (
                        <Shimmer
                            key={i}
                            className={cn("h-9 rounded-lg", i === actions - 1 ? "w-32" : "w-24")}
                            delay={-800 - i * 240}
                        />
                    ))}
                </div>
            )}
        </div>
    )
}

export function SkeletonKpiStrip({ count = 4 }: { count?: number }) {
    const gridCols =
        count === 3
            ? "grid-cols-1 sm:grid-cols-3"
            : count === 2
              ? "grid-cols-1 sm:grid-cols-2"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"

    return (
        <div
            className={cn("grid gap-3", gridCols, SKELETON_ENTER)}
            style={{ animationDelay: "60ms" }}
        >
            {Array.from({ length: count }, (_, i) => (
                <div
                    key={i}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4"
                >
                    <Shimmer className="h-3 w-24" delay={-240 - i * 200} />
                    <Shimmer
                        className="h-8 w-32 max-w-full"
                        delay={-460 - i * 200}
                        duration={2.9}
                    />
                    <Shimmer className="h-3 w-28 max-w-full" delay={-680 - i * 200} />
                </div>
            ))}
        </div>
    )
}

export function SkeletonTabsBar({
    tabs = 3,
    withSearch = true,
}: {
    tabs?: number
    withSearch?: boolean
}) {
    return (
        <div
            className={cn(
                "flex flex-wrap items-center justify-between gap-3 border-b border-[var(--surface-border)] pb-3",
                SKELETON_ENTER
            )}
            style={{ animationDelay: "100ms" }}
        >
            <div className="flex flex-wrap items-center gap-2">
                {Array.from({ length: tabs }, (_, i) => (
                    <Shimmer
                        key={i}
                        className={cn("h-8 rounded-lg", i === 0 ? "w-28" : "w-24")}
                        delay={-300 - i * 180}
                    />
                ))}
            </div>
            {withSearch && (
                <div className="flex items-center gap-2">
                    <Shimmer className="h-8 w-52 max-w-full rounded-lg" delay={-900} />
                    <Shimmer className="h-8 w-24 rounded-lg" delay={-1150} />
                </div>
            )}
        </div>
    )
}

export function SkeletonTableCard({
    rows = 6,
    columns = 4,
    delayMs = 140,
}: {
    rows?: number
    columns?: number
    delayMs?: number
}) {
    return (
        <div
            className={cn(
                "overflow-hidden rounded-xl border border-[var(--surface-border)] bg-[var(--card)]",
                SKELETON_ENTER
            )}
            style={{ animationDelay: `${delayMs}ms` }}
        >
            <div className="flex items-center justify-between gap-4 border-b border-[var(--surface-border)] px-4 py-3">
                <Shimmer className="h-4 w-36" delay={-400} />
                <Shimmer className="h-3.5 w-24" delay={-850} duration={2.9} />
            </div>
            <div className="divide-y divide-[var(--surface-border)]">
                {Array.from({ length: rows }, (_, rowIdx) => (
                    <div
                        key={rowIdx}
                        className="flex items-center justify-between gap-4 px-4 py-3.5"
                    >
                        <div className="min-w-0 flex-1 space-y-2">
                            <Shimmer
                                className="h-3.5 w-52 max-w-full"
                                delay={-500 - rowIdx * 240}
                            />
                            <Shimmer
                                className="h-2.5 w-28 max-w-full"
                                delay={-680 - rowIdx * 240}
                                duration={2.8}
                            />
                        </div>
                        <div className="hidden items-center gap-6 sm:flex">
                            {Array.from({ length: Math.max(1, columns - 1) }, (_, colIdx) => (
                                <Shimmer
                                    key={colIdx}
                                    className="h-3.5 w-20"
                                    delay={-780 - rowIdx * 240 - colIdx * 120}
                                    duration={3}
                                />
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}

export function SkeletonCardGrid({
    count = 6,
    columns = 3,
    delayMs = 140,
}: {
    count?: number
    columns?: 2 | 3 | 4
    delayMs?: number
}) {
    const gridClass =
        columns === 2
            ? "grid-cols-1 md:grid-cols-2"
            : columns === 4
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"

    return (
        <div
            className={cn("grid gap-4", gridClass, SKELETON_ENTER)}
            style={{ animationDelay: `${delayMs}ms` }}
        >
            {Array.from({ length: count }, (_, i) => (
                <div
                    key={i}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4"
                >
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-4 w-32" delay={-300 - i * 180} />
                        <Shimmer className="h-5 w-16 rounded-full" delay={-460 - i * 180} />
                    </div>
                    <Shimmer className="h-3 w-full" delay={-620 - i * 180} duration={2.9} />
                    <Shimmer className="h-3 w-3/4" delay={-780 - i * 180} />
                    <div className="mt-1 flex items-center justify-between pt-2 border-t border-[var(--surface-border)]">
                        <Shimmer className="h-3 w-20" delay={-920 - i * 180} />
                        <Shimmer className="h-7 w-20 rounded-md" delay={-1060 - i * 180} />
                    </div>
                </div>
            ))}
        </div>
    )
}
