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
                    "min-w-0 flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden",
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
                "min-w-0 flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden relative transition-colors duration-200",
                isUpdating && "border-primary/30 shadow-xs",
                onClick && "cursor-pointer hover:border-primary/40 active:scale-[0.99] transition-all duration-150 select-none",
                className
            )}
        >
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-start justify-between gap-1 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                    {icon && <span className="text-muted-foreground size-3.5 shrink-0 flex items-center justify-center">{icon}</span>}
                    <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground truncate">
                        {title}
                    </span>
                    {isUpdating && (
                        <Loader2 className="size-3 animate-spin text-primary shrink-0 opacity-80" />
                    )}
                </div>
                {renderedBadge && <div className="flex shrink-0 items-center">{renderedBadge}</div>}
            </div>

            <div className={cn("p-3 sm:p-4 flex-1 flex flex-col justify-between transition-opacity duration-200", isUpdating && "opacity-60")}>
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
