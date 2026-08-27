import type { DailyMetricPoint } from "@/types/dashboard"

export interface SalesChartPoint {
    date: string
    formattedDate: string
    revenue: number
    orders: number
    compareRevenue?: number
    compareOrders?: number
    currDateLabel?: string
    prevDateLabel?: string
}

function formatChartDate(dateValue: string): string {
    const date = new Date(dateValue)
    return Number.isNaN(date.getTime())
        ? dateValue
        : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
}

function buildMetricMap(
    revenuePoints: DailyMetricPoint[],
    orderPoints: DailyMetricPoint[],
): SalesChartPoint[] {
    const map = new Map<string, SalesChartPoint>()

    for (const point of revenuePoints) {
        map.set(point.date, {
            date: point.date,
            formattedDate: formatChartDate(point.date),
            revenue: Number(point.value) || 0,
            orders: 0,
        })
    }

    for (const point of orderPoints) {
        const existing = map.get(point.date)
        if (existing) {
            existing.orders = Number(point.value) || 0
            continue
        }

        map.set(point.date, {
            date: point.date,
            formattedDate: formatChartDate(point.date),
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
    const current = buildMetricMap(currentRevenue, currentOrders)
    if (!isComparing) return current

    const previous = buildMetricMap(previousRevenue, previousOrders)
    const maxLength = Math.max(current.length, previous.length, 1)
    const combined: SalesChartPoint[] = []

    for (let index = 0; index < maxLength; index += 1) {
        const currentPoint = current[index]
        const previousPoint = previous[index]
        const pointLabel = currentPoint?.formattedDate || `D${index + 1}`

        combined.push({
            date: currentPoint?.date || `idx-${index}`,
            formattedDate: pointLabel,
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
