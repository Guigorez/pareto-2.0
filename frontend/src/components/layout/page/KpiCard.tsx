"use client"

import React from 'react'
import { TrendingUp, TrendingDown, Minus, Loader2 } from 'lucide-react'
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
    isUpdating?: boolean
    density?: "standard" | "compact"
    className?: string
    onClick?: () => void
}

interface ParsedMetric {
    val: number
    prefix: string
    suffix: string
    decimals: number
}

const VALID_PREFIXES = new Set(["r$", "$", "us$", "€", "£", "+", "-", ""])
const VALID_SUFFIXES = new Set(["%", "un", "un.", "unids", "itens", "ped.", "pçs", "x", "h", "m", "s", ""])

function tryParseMetric(str: string): ParsedMetric | null {
    const trimmed = str.trim()
    if (!trimmed || trimmed === "—" || trimmed === "-") return null

    const match = trimmed.match(/^([^\d\-+]*)([+\-]?[\d.,]+)([^\d]*)$/)
    if (!match) return null

    const rawPrefix = match[1].trim().toLowerCase()
    const numStr = match[2]
    const rawSuffix = match[3].trim().toLowerCase()

    if (!VALID_PREFIXES.has(rawPrefix) || !VALID_SUFFIXES.has(rawSuffix)) {
        return null
    }

    if (!/\d/.test(numStr)) return null

    let normalizedNumStr = numStr
    let detectedDecimals = 0

    if (numStr.includes(",") && numStr.includes(".")) {
        const lastComma = numStr.lastIndexOf(",")
        const lastDot = numStr.lastIndexOf(".")
        if (lastComma > lastDot) {
            normalizedNumStr = numStr.replace(/\./g, "").replace(",", ".")
            detectedDecimals = numStr.length - 1 - lastComma
        } else {
            normalizedNumStr = numStr.replace(/,/g, "")
            detectedDecimals = numStr.length - 1 - lastDot
        }
    } else if (numStr.includes(",")) {
        const lastComma = numStr.lastIndexOf(",")
        normalizedNumStr = numStr.replace(",", ".")
        detectedDecimals = numStr.length - 1 - lastComma
    } else if (numStr.includes(".")) {
        const parts = numStr.split(".")
        if (parts.length === 2 && parts[1].length <= 2) {
            detectedDecimals = parts[1].length
        } else {
            normalizedNumStr = numStr.replace(/\./g, "")
            detectedDecimals = 0
        }
    }

    const parsed = parseFloat(normalizedNumStr)
    if (isNaN(parsed)) return null

    return {
        val: parsed,
        prefix: match[1],
        suffix: match[3],
        decimals: detectedDecimals,
    }
}

export function KpiCard({
    title,
    value,
    numericValue,
    animateValue = true,
    decimals,
    prefix,
    suffix,
    duration = 380,
    subtitle,
    badge,
    trend,
    icon,
    isLoading = false,
    isUpdating = false,
    density = "standard",
    className,
    onClick,
}: KpiCardProps) {
    const displayValue = React.useMemo(() => {
        if (!animateValue) {
            return value
        }

        if (numericValue !== undefined) {
            const num = typeof numericValue === 'number' ? numericValue : parseFloat(String(numericValue));
            if (Number.isFinite(num)) {
                return (
                    <NumberTicker
                        value={num}
                        decimals={decimals ?? 0}
                        prefix={prefix}
                        suffix={suffix}
                        duration={duration}
                    />
                )
            }
        }

        if (typeof value === 'number') {
            if (Number.isFinite(value)) {
                return (
                    <NumberTicker
                        value={value}
                        decimals={decimals ?? 0}
                        prefix={prefix}
                        suffix={suffix}
                        duration={duration}
                    />
                )
            }
        }

        if (typeof value === 'string') {
            const parsed = tryParseMetric(value)
            if (parsed) {
                return (
                    <NumberTicker
                        value={parsed.val}
                        decimals={decimals ?? parsed.decimals}
                        prefix={prefix ?? parsed.prefix}
                        suffix={suffix ?? parsed.suffix}
                        duration={duration}
                    />
                )
            }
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
                    {trend.label && <span className="text-[10px] font-normal opacity-80">{trend.label}</span>}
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
                    "min-w-0 flex flex-col justify-between space-y-2 rounded-lg",
                    "animate-in fade-in duration-500 fill-mode-backwards motion-reduce:animate-none",
                    density === "compact" ? "p-3 sm:p-4" : "p-3.5 sm:p-5",
                    className
                )}
                style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
                <div className="flex items-center justify-between gap-1 shrink-0">
                    <Skeleton className="h-3.5 w-24 rounded" />
                    <Skeleton className="h-4 w-12 rounded-full" />
                </div>
                <div className="flex-1 flex flex-col justify-between space-y-2 mt-2">
                    <Skeleton className="h-8 w-32 rounded" />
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
                "min-w-0 flex flex-col justify-between relative rounded-lg will-change-transform",
                "animate-in fade-in slide-in-from-bottom-1 duration-500 fill-mode-backwards motion-reduce:animate-none",
                "transition-[transform,box-shadow,background-color,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                "hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.18)] dark:hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.6)]",
                "motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:shadow-none",
                density === "compact" ? "p-3 sm:p-4" : "p-3.5 sm:p-5",
                isUpdating && "opacity-80",
                onClick && "cursor-pointer hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 active:scale-[0.99] select-none",
                className
            )}
            style={{ animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            <div className="flex items-center justify-between gap-1.5 shrink-0 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                    {icon && <span className="text-zinc-400 dark:text-zinc-500 size-3.5 shrink-0 flex items-center justify-center">{icon}</span>}
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
                        {title}
                    </span>
                    {isUpdating && (
                        <Loader2 className="size-3 animate-spin text-primary shrink-0 opacity-80" />
                    )}
                </div>
                {renderedBadge && <div className="flex shrink-0 items-center">{renderedBadge}</div>}
            </div>

            <div className={cn("flex-1 flex flex-col justify-between transition-opacity duration-200 mt-1", isUpdating && "opacity-60")}>
                <div className={cn(
                    "font-semibold tabular-nums tracking-tight text-zinc-950 dark:text-zinc-50 break-words",
                    density === "compact" ? "text-lg min-[400px]:text-xl sm:text-2xl font-sans" : "text-xl min-[400px]:text-2xl sm:text-3xl font-mono",
                )}>
                    {displayValue}
                </div>
                {subtitle && (
                    <p className={cn(
                        "text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5",
                        density === "compact" ? "font-sans" : "font-mono",
                    )}>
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
        cols === 2 ? "grid-cols-1 sm:grid-cols-2 divide-y divide-[var(--surface-border)] sm:py-5 sm:divide-x-0 sm:divide-y-0 sm:[&>[data-slot=kpi-card]]:py-0 sm:[&>[data-slot=kpi-card]:not(:last-child)]:border-r sm:[&>[data-slot=kpi-card]]:border-[var(--surface-border)]" :
        cols === 3 ? "grid-cols-1 sm:grid-cols-3 divide-y divide-[var(--surface-border)] sm:py-5 sm:divide-x-0 sm:divide-y-0 sm:[&>[data-slot=kpi-card]]:py-0 sm:[&>[data-slot=kpi-card]:not(:last-child)]:border-r sm:[&>[data-slot=kpi-card]]:border-[var(--surface-border)]" :
        "grid-cols-2 lg:grid-cols-4 max-lg:[&>*:nth-child(odd)]:border-r max-lg:[&>*:nth-child(odd)]:border-[var(--surface-border)] max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:nth-child(n+3)]:border-[var(--surface-border)] lg:py-5 lg:[&>[data-slot=kpi-card]]:py-0 lg:[&>[data-slot=kpi-card]:not(:last-child)]:border-r lg:[&>[data-slot=kpi-card]]:border-[var(--surface-border)]"

    return (
        <div
            data-slot="kpi-grid"
            className={cn(
                "card-surface-elevated grid rounded-xl border border-[var(--surface-border)] bg-white shadow-xs dark:bg-[#131316] w-full items-stretch mb-5 sm:mb-6",
                gridColsClass,
                className
            )}
        >
            {children}
        </div>
    )
}
