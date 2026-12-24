"use client"

import type { ComponentProps, CSSProperties } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"

type ShimmerProps = ComponentProps<typeof Skeleton> & {
    /** Atraso (ms) do brilho; negativo distribui a varredura entre blocos. */
    delay?: number
    /** Duração (s) do ciclo de brilho. */
    duration?: number
}

function Shimmer({ className, delay = 0, duration = 2.6, style, ...props }: ShimmerProps) {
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

const enter = "animate-enter-smooth motion-reduce:animate-none"

export function SalesDashboardSkeleton({ className }: { className?: string }) {
    return (
        <div
            className={cn(styles.content, enter, className)}
            role="status"
            aria-busy="true"
            aria-label="Carregando vendas"
        >
            <div className={styles.heading}>
                <div className="space-y-2">
                    <Shimmer className="h-8 w-32" delay={-200} />
                    <Shimmer className="h-3 w-44" delay={-650} duration={2.9} />
                </div>
                <div className="flex gap-2 flex-wrap">
                    <Shimmer className="h-8 w-40" delay={-1000} duration={3.1} />
                    <Shimmer className="h-8 w-28" delay={-1400} />
                    <Shimmer className="h-8 w-24" delay={-1800} duration={2.8} />
                </div>
            </div>
            <div className={styles.filters}>
                <Shimmer className="h-9 w-full max-w-80" delay={-400} />
                <Shimmer className="h-9 w-40" delay={-1250} duration={2.9} />
            </div>
            <div className={styles.metrics}>
                {[0, 1, 2, 3].map((item) => (
                    <div className={styles.metric} key={item}>
                        <Shimmer className="h-3 w-20" delay={-300 - item * 220} />
                        <Shimmer className="h-8 w-28 my-3 max-w-full" delay={-520 - item * 220} duration={2.9} />
                        <Shimmer className="h-3 w-24 max-w-full" delay={-780 - item * 220} />
                    </div>
                ))}
            </div>
            <div className={cn(styles.analysis, enter)} style={{ animationDelay: "70ms" }}>
                <div className={styles.panel}>
                    <div className={styles.panelHeading}>
                        <Shimmer className="h-4 w-36" delay={-500} />
                        <Shimmer className="h-8 w-40" delay={-1100} duration={3} />
                    </div>
                    <div className="p-5">
                        <Shimmer className="h-64 w-full" delay={-900} duration={3.2} />
                    </div>
                </div>
                <div className={styles.panel}>
                    <div className={styles.panelHeading}>
                        <Shimmer className="h-4 w-28" delay={-700} />
                    </div>
                    <div className={styles.distributionControls}>
                        <Shimmer className="h-8 w-48 max-w-full" delay={-1300} />
                    </div>
                    <div className={styles.rankings}>
                        {[0, 1, 2, 3, 4].map((item) => (
                            <div key={item} className="space-y-2">
                                <Shimmer className="h-3 w-28" delay={-350 - item * 260} />
                                <Shimmer className="h-2.5 w-36 max-w-full" delay={-480 - item * 260} duration={2.9} />
                                <Shimmer className="h-1 w-full" delay={-620 - item * 260} />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className={styles.products}>
                <div className={styles.tableHeading}>
                    <Shimmer className="h-4 w-28" delay={-800} />
                    <Shimmer className="h-3 w-24" delay={-1350} duration={2.9} />
                </div>
                <div className="divide-y divide-border">
                    {[0, 1, 2, 3, 4, 5].map((item) => (
                        <div key={item} className="flex items-center justify-between gap-4 p-4">
                            <div className="space-y-2 min-w-0">
                                <Shimmer className="h-3 w-56 max-w-full" delay={-600 - item * 310} />
                                <Shimmer className="h-2.5 w-20" delay={-760 - item * 310} duration={2.8} />
                            </div>
                            <Shimmer className="h-4 w-20 shrink-0" delay={-1000 - item * 310} duration={3.1} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}
