import type { DailyMetricPoint } from "@/types/dashboard"

export interface SalesChartPoint {
    date: string
    formattedDate: string
    fullDateLabel?: string
    revenue: number
    orders: number
    compareRevenue?: number
    compareOrders?: number
    currDateLabel?: string
    prevDateLabel?: string
}

function parsePointDate(dateValue: string): Date | null {
    if (!dateValue) return null
    const clean = String(dateValue).split("T")[0]
    const parts = clean.split("-")
    if (parts.length === 3) {
        const year = parseInt(parts[0], 10)
        const month = parseInt(parts[1], 10) - 1
        const day = parseInt(parts[2], 10)
        if (!Number.isNaN(year) && !Number.isNaN(month) && !Number.isNaN(day)) {
            return new Date(year, month, day)
        }
    }
    const date = new Date(dateValue)
    return Number.isNaN(date.getTime()) ? null : date
}

function formatChartDate(dateValue: string, isMultiYear: boolean): string {
    const date = parsePointDate(dateValue)
    if (!date) return dateValue
    return isMultiYear
        ? date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })
        : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
}

function formatFullDate(dateValue: string): string {
    const date = parsePointDate(dateValue)
    if (!date) return dateValue
    return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
}

function buildMetricMap(
    revenuePoints: DailyMetricPoint[],
    orderPoints: DailyMetricPoint[],
    isMultiYear: boolean,
): SalesChartPoint[] {
    const map = new Map<string, SalesChartPoint>()

    for (const point of revenuePoints) {
        const dateStr = String(point.date)
        map.set(dateStr, {
            date: dateStr,
            formattedDate: formatChartDate(dateStr, isMultiYear),
            fullDateLabel: formatFullDate(dateStr),
            revenue: Number(point.value) || 0,
            orders: 0,
        })
    }

    for (const point of orderPoints) {
        const dateStr = String(point.date)
        const existing = map.get(dateStr)
        if (existing) {
            existing.orders = Number(point.value) || 0
            continue
        }

        map.set(dateStr, {
            date: dateStr,
            formattedDate: formatChartDate(dateStr, isMultiYear),
            fullDateLabel: formatFullDate(dateStr),
            revenue: 0,
            orders: Number(point.value) || 0,
        })
    }

    return Array.from(map.values())
}

export function buildSalesChartSeries(
    currentRevenue: DailyMetricPoint[] = [],
    currentOrders: DailyMetricPoint[] = [],
    previousRevenue: DailyMetricPoint[] = [],
    previousOrders: DailyMetricPoint[] = [],
    isComparing = false,
): SalesChartPoint[] {
    let isMultiYear = false
    const allRevenue = currentRevenue.length > 0 ? currentRevenue : previousRevenue
    if (allRevenue.length > 1) {
        const firstDate = parsePointDate(String(allRevenue[0].date))
        const lastDate = parsePointDate(String(allRevenue[allRevenue.length - 1].date))
        if (firstDate && lastDate && firstDate.getFullYear() !== lastDate.getFullYear()) {
            isMultiYear = true
        }
    }

    const current = buildMetricMap(currentRevenue, currentOrders, isMultiYear)
    if (!isComparing) return current

    const previous = buildMetricMap(previousRevenue, previousOrders, isMultiYear)
    const maxLength = Math.max(current.length, previous.length, 1)
    const combined: SalesChartPoint[] = []

    for (let index = 0; index < maxLength; index += 1) {
        const currentPoint = current[index]
        const previousPoint = previous[index]
        const pointLabel = currentPoint?.formattedDate || `D${index + 1}`

        combined.push({
            date: currentPoint?.date || previousPoint?.date || `idx-${index}`,
            formattedDate: pointLabel,
            fullDateLabel: currentPoint?.fullDateLabel || previousPoint?.fullDateLabel,
            currDateLabel: currentPoint?.formattedDate || "-",
            prevDateLabel: previousPoint?.formattedDate || "-",
            revenue: currentPoint?.revenue ?? 0,
            orders: currentPoint?.orders ?? 0,
            compareRevenue: previousPoint?.revenue ?? 0,
            compareOrders: previousPoint?.orders ?? 0,
        })
    }

    return combined
}
