"use client"

import React from 'react'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { NumberTicker } from '@/components/ui/number-ticker'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

export interface KpiTrend {
    value: string | number
    direction?: "up" | "down" | "neutral"
    label?: string
}

interface KpiCardProps {
    title: React.ReactNode
    value: React.ReactNode
    numericValue?: number
    animateValue?: boolean
    decimals?: number
    prefix?: string
    suffix?: string
    duration?: number
    subtitle?: React.ReactNode
    badge?: React.ReactNode
    trend?: KpiTrend
    icon?: React.ReactNode
    isLoading?: boolean
    className?: string
    onClick?: () => void
}

export function KpiCard({
    title,
    value,
    numericValue,
    animateValue,
    decimals = 0,
    prefix,
    suffix,
    duration,
    subtitle,
    badge,
    trend,
    icon,
    isLoading = false,
    className,
    onClick,
}: KpiCardProps) {
    const displayValue = React.useMemo(() => {
        if (numericValue !== undefined) {
            return (
                <NumberTicker
                    value={numericValue}
                    decimals={decimals}
                    prefix={prefix}
                    suffix={suffix}
                    duration={duration}
                />
            )
        }
        if (animateValue && typeof value === 'number') {
            return (
                <NumberTicker
                    value={value}
                    decimals={decimals}
                    prefix={prefix}
                    suffix={suffix}
                    duration={duration}
                />
            )
        }
        return value
    }, [numericValue, animateValue, value, decimals, prefix, suffix, duration])

    const renderedBadge = React.useMemo(() => {
        if (badge) return badge
        if (trend) {
            const dir = trend.direction || "neutral"
            const variant = dir === "up" ? "success" : dir === "down" ? "danger" : "neutral"
            const IconComp = dir === "up" ? TrendingUp : dir === "down" ? TrendingDown : Minus
            return (
                <Badge variant={variant} size="xs" className="gap-1 font-semibold">
                    <IconComp className="size-3" />
                    <span>{trend.value}</span>
                    {trend.label && <span className="text-[9px] opacity-75">{trend.label}</span>}
                </Badge>
            )
        }
        return null
    }, [badge, trend])

    if (isLoading) {
        return (
            <div
                data-slot="kpi-card"
                className={cn(
                    "min-w-0 flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs",
                    className
                )}
            >
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-center justify-between gap-1 shrink-0">
                    <Skeleton className="h-3.5 w-24 rounded" />
                    <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between space-y-2">
                    <Skeleton className="h-7 w-32 rounded" />
                    <Skeleton className="h-3 w-40 rounded" />
                </div>
            </div>
        )
    }

    return (
        <div
            data-slot="kpi-card"
            onClick={onClick}
            className={cn(
                "min-w-0 flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs",
                onClick && "cursor-pointer hover:border-primary/40 active:scale-[0.99] transition-all duration-150 select-none",
                className
            )}
        >
            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                    {icon && <span className="text-muted-foreground size-3.5 shrink-0 flex items-center justify-center">{icon}</span>}
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground truncate">
                        {title}
                    </span>
                </div>
                {renderedBadge && <div className="flex shrink-0 items-center">{renderedBadge}</div>}
            </div>

            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                    {displayValue}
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
