import React from 'react'
import { cn } from '@/lib/utils'

interface KpiCardProps {
    title: React.ReactNode
    value: React.ReactNode
    subtitle?: React.ReactNode
    badge?: React.ReactNode
    className?: string
    onClick?: () => void
}

export function KpiCard({
    title,
    value,
    subtitle,
    badge,
    className,
    onClick,
}: KpiCardProps) {
    return (
        <div
            data-slot="kpi-card"
            onClick={onClick}
            className={cn(
                "min-w-0 flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs",
                onClick && "cursor-pointer hover:border-primary/40 transition-colors",
                className
            )}
        >
            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">
                    {title}
                </span>
                {badge && <div className="flex shrink-0 items-center">{badge}</div>}
            </div>

            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                    {value}
                </div>
                {subtitle && (
                    <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                        {subtitle}
                    </p>
                )}
            </div>
        </div>
    )
}

interface KpiGridProps {
    children: React.ReactNode
    className?: string
    cols?: 2 | 3 | 4
}

export function KpiGrid({ children, className, cols = 4 }: KpiGridProps) {
    const gridColsClass = 
        cols === 2 ? "grid-cols-1 sm:grid-cols-2" :
        cols === 3 ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" :
        "grid-cols-2 sm:grid-cols-2 lg:grid-cols-4"

    return (
        <div data-slot="kpi-grid" className={cn(
            "grid gap-2 sm:gap-3.5 w-full items-stretch mb-5 sm:mb-6",
            gridColsClass,
            className
        )}>
            {children}
        </div>
    )
}
