import type { DailyMetricPoint, HourlySeries } from "@/types/dashboard"

export type SalesChartMetric = "revenue" | "orders" | "ticket"
export type SalesChartGranularity = "day" | "hour" | "day_of_month"

export interface SalesHourlyCoverage {
    ordersTotal: number
    ordersWithHour: number
    ordersWithoutHour: number
    revenueWithoutHour: number
}

export interface SalesChartPoint {
    date: string
    formattedDate: string
    fullDateLabel?: string
    revenue: number
    orders: number
    ticket: number
    compareRevenue?: number
    compareOrders?: number
    compareTicket?: number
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

function ensurePoint(map: Map<string, SalesChartPoint>, dateStr: string, isMultiYear: boolean): SalesChartPoint {
    const existing = map.get(dateStr)
    if (existing) return existing

    const point: SalesChartPoint = {
        date: dateStr,
        formattedDate: formatChartDate(dateStr, isMultiYear),
        fullDateLabel: formatFullDate(dateStr),
        revenue: 0,
        orders: 0,
        ticket: 0,
    }
    map.set(dateStr, point)
    return point
}

function buildMetricMap(
    revenuePoints: DailyMetricPoint[],
    orderPoints: DailyMetricPoint[],
    ticketPoints: DailyMetricPoint[],
    isMultiYear: boolean,
): SalesChartPoint[] {
    const map = new Map<string, SalesChartPoint>()

    for (const point of revenuePoints) {
        const dateStr = String(point.date)
        ensurePoint(map, dateStr, isMultiYear).revenue = Number(point.value) || 0
    }

    for (const point of orderPoints) {
        const dateStr = String(point.date)
        ensurePoint(map, dateStr, isMultiYear).orders = Number(point.value) || 0
    }

    const explicitTickets = new Map<string, number>()
    for (const point of ticketPoints) {
        const dateStr = String(point.date)
        ensurePoint(map, dateStr, isMultiYear)
        const value = Number(point.value) || 0
        if (value > 0) explicitTickets.set(dateStr, value)
    }

    for (const point of map.values()) {
        const explicitTicket = explicitTickets.get(point.date)
        point.ticket = explicitTicket
            ?? (point.orders > 0 ? Number((point.revenue / point.orders).toFixed(2)) : 0)
    }

    return Array.from(map.values())
}

export function buildSalesChartSeries(
    currentRevenue: DailyMetricPoint[] = [],
    currentOrders: DailyMetricPoint[] = [],
    previousRevenue: DailyMetricPoint[] = [],
    previousOrders: DailyMetricPoint[] = [],
    isComparing = false,
    currentTicket: DailyMetricPoint[] = [],
    previousTicket: DailyMetricPoint[] = [],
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

    const current = buildMetricMap(currentRevenue, currentOrders, currentTicket, isMultiYear)
    if (!isComparing) return current

    const previous = buildMetricMap(previousRevenue, previousOrders, previousTicket, isMultiYear)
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
            ticket: currentPoint?.ticket ?? 0,
            compareRevenue: previousPoint?.revenue ?? 0,
            compareOrders: previousPoint?.orders ?? 0,
            compareTicket: previousPoint?.ticket ?? 0,
        })
    }

    return combined
}

interface MetricBucket {
    date: string
    revenue: number
    orders: number
    ticket: number
}

function pad2(value: number): string {
    return String(value).padStart(2, "0")
}

function parseHourFromDate(dateValue: string): number | null {
    const match = String(dateValue).match(/[T ](\d{2}):/)
    if (!match) return null
    const hour = Number(match[1])
    return hour >= 0 && hour <= 23 ? hour : null
}

function parseDayOfMonth(dateValue: string): number | null {
    const parsed = parsePointDate(dateValue)
    return parsed ? parsed.getDate() : null
}

function buildKeyedMetricMap(
    revenuePoints: DailyMetricPoint[],
    orderPoints: DailyMetricPoint[],
    ticketPoints: DailyMetricPoint[],
    keyOf: (dateValue: string) => number | null,
): Map<number, MetricBucket> {
    const map = new Map<number, MetricBucket>()
    const ensure = (dateValue: string, key: number): MetricBucket => {
        const existing = map.get(key)
        if (existing) return existing
        const bucket: MetricBucket = { date: dateValue, revenue: 0, orders: 0, ticket: 0 }
        map.set(key, bucket)
        return bucket
    }

    for (const point of revenuePoints) {
        const dateValue = String(point.date)
        const key = keyOf(dateValue)
        if (key === null) continue
        ensure(dateValue, key).revenue = Number(point.value) || 0
    }
    for (const point of orderPoints) {
        const dateValue = String(point.date)
        const key = keyOf(dateValue)
        if (key === null) continue
        ensure(dateValue, key).orders = Number(point.value) || 0
    }

    const explicitTickets = new Map<number, number>()
    for (const point of ticketPoints) {
        const dateValue = String(point.date)
        const key = keyOf(dateValue)
        if (key === null) continue
        ensure(dateValue, key)
        const value = Number(point.value) || 0
        if (value > 0) explicitTickets.set(key, value)
    }

    for (const [key, bucket] of map.entries()) {
        const explicitTicket = explicitTickets.get(key)
        bucket.ticket = explicitTicket
            ?? (bucket.orders > 0 ? Number((bucket.revenue / bucket.orders).toFixed(2)) : 0)
    }
    return map
}

function formatHourLabel(dateValue: string, hour: number, isMultiYear: boolean): string {
    const hourLabel = `${pad2(hour)}h`
    if (!parsePointDate(dateValue)) return hourLabel
    return `${formatChartDate(dateValue, isMultiYear)} ${hourLabel}`
}

function bucketsSpanDifferentYears(
    current: Map<number, MetricBucket>,
    previous: Map<number, MetricBucket>,
): boolean {
    const years = new Set<number>()
    for (const bucket of [...current.values(), ...previous.values()]) {
        const year = parsePointDate(bucket.date)?.getFullYear()
        if (year !== undefined) years.add(year)
    }
    return years.size > 1
}

function formatFullHourLabel(dateValue: string | undefined, hour: number): string {
    const hourLabel = `${pad2(hour)}h`
    if (!dateValue) return hourLabel
    const fullDate = formatFullDate(dateValue)
    return fullDate === dateValue ? hourLabel : `${fullDate}, ${hourLabel}`
}

function sameCalendarDay(first?: Date, second?: Date): boolean {
    if (!first || !second) return false
    return first.getFullYear() === second.getFullYear()
        && first.getMonth() === second.getMonth()
        && first.getDate() === second.getDate()
}

function isMonthRange(start?: Date, end?: Date): boolean {
    if (!start || !end) return false
    return start.getFullYear() === end.getFullYear()
        && start.getMonth() === end.getMonth()
        && start.getDate() === 1
}

export interface SalesChartGranularityParams {
    isComparing: boolean
    startDate?: Date
    endDate?: Date
    previousStartDate?: Date
    previousEndDate?: Date
    dateFilter?: string
}

const MONTH_SCOPED_FILTERS = new Set(["mes", "mes_passado", "mes_retrasado"])

export function resolveSalesChartGranularity({
    isComparing, startDate, endDate, previousStartDate, previousEndDate, dateFilter,
}: SalesChartGranularityParams): SalesChartGranularity {
    if (!isComparing) return "day"
    if (dateFilter && MONTH_SCOPED_FILTERS.has(dateFilter)) return "day_of_month"
    if (sameCalendarDay(startDate, endDate) && sameCalendarDay(previousStartDate, previousEndDate)) return "hour"
    if (
        !sameCalendarDay(startDate, endDate)
        && !sameCalendarDay(previousStartDate, previousEndDate)
        && isMonthRange(startDate, endDate)
        && isMonthRange(previousStartDate, previousEndDate)
    ) {
        return "day_of_month"
    }
    return "day"
}

export function buildSalesHourlyCoverage(series?: HourlySeries | null): SalesHourlyCoverage | undefined {
    if (!series) return undefined
    const ordersTotal = Number(series.orders_total) || 0
    const ordersWithHour = Number(series.orders_with_hour) || 0
    const ordersWithoutHourRaw = Number(series.orders_without_hour)
    const ordersWithoutHour = Number.isFinite(ordersWithoutHourRaw)
        ? ordersWithoutHourRaw
        : Math.max(0, ordersTotal - ordersWithHour)
    return {
        ordersTotal,
        ordersWithHour,
        ordersWithoutHour,
        revenueWithoutHour: Number(series.revenue_without_hour) || 0,
    }
}

export function buildSalesHourlyChartSeries(
    currentRevenue: DailyMetricPoint[] = [],
    currentOrders: DailyMetricPoint[] = [],
    previousRevenue: DailyMetricPoint[] = [],
    previousOrders: DailyMetricPoint[] = [],
    isComparing = true,
    currentTicket: DailyMetricPoint[] = [],
    previousTicket: DailyMetricPoint[] = [],
): SalesChartPoint[] {
    const current = buildKeyedMetricMap(currentRevenue, currentOrders, currentTicket, parseHourFromDate)
    const previous = isComparing
        ? buildKeyedMetricMap(previousRevenue, previousOrders, previousTicket, parseHourFromDate)
        : new Map<number, MetricBucket>()
    const isMultiYear = bucketsSpanDifferentYears(current, previous)

    const points: SalesChartPoint[] = []
    for (let hour = 0; hour < 24; hour += 1) {
        const currentBucket = current.get(hour)
        const previousBucket = previous.get(hour)
        const dateValue = currentBucket?.date || previousBucket?.date || `hour-${hour}`
        const point: SalesChartPoint = {
            date: dateValue,
            formattedDate: `${pad2(hour)}h`,
            fullDateLabel: formatFullHourLabel(currentBucket?.date || previousBucket?.date, hour),
            revenue: currentBucket?.revenue ?? 0,
            orders: currentBucket?.orders ?? 0,
            ticket: currentBucket?.ticket ?? 0,
            currDateLabel: currentBucket ? formatHourLabel(currentBucket.date, hour, isMultiYear) : "-",
        }
        if (isComparing) {
            point.prevDateLabel = previousBucket ? formatHourLabel(previousBucket.date, hour, isMultiYear) : "-"
            point.compareRevenue = previousBucket?.revenue ?? 0
            point.compareOrders = previousBucket?.orders ?? 0
            point.compareTicket = previousBucket?.ticket ?? 0
        }
        points.push(point)
    }
    return points
}

export function buildSalesDayOfMonthChartSeries(
    currentRevenue: DailyMetricPoint[] = [],
    currentOrders: DailyMetricPoint[] = [],
    previousRevenue: DailyMetricPoint[] = [],
    previousOrders: DailyMetricPoint[] = [],
    isComparing = true,
    currentTicket: DailyMetricPoint[] = [],
    previousTicket: DailyMetricPoint[] = [],
): SalesChartPoint[] {
    const current = buildKeyedMetricMap(currentRevenue, currentOrders, currentTicket, parseDayOfMonth)
    const previous = isComparing
        ? buildKeyedMetricMap(previousRevenue, previousOrders, previousTicket, parseDayOfMonth)
        : new Map<number, MetricBucket>()

    const currentDays = Array.from(current.keys())
    const previousDays = Array.from(previous.keys())
    const maxDay = currentDays.length > 0
        ? Math.max(...currentDays)
        : previousDays.length > 0 ? Math.max(...previousDays) : 1
    const isMultiYear = bucketsSpanDifferentYears(current, previous)

    const points: SalesChartPoint[] = []
    for (let day = 1; day <= maxDay; day += 1) {
        const currentBucket = current.get(day)
        const previousBucket = previous.get(day)
        const point: SalesChartPoint = {
            date: currentBucket?.date || previousBucket?.date || `dom-${day}`,
            formattedDate: pad2(day),
            fullDateLabel: `Dia ${pad2(day)}`,
            revenue: currentBucket?.revenue ?? 0,
            orders: currentBucket?.orders ?? 0,
            ticket: currentBucket?.ticket ?? 0,
            currDateLabel: currentBucket ? formatChartDate(currentBucket.date, isMultiYear) : "-",
        }
        if (isComparing) {
            point.prevDateLabel = previousBucket ? formatChartDate(previousBucket.date, isMultiYear) : "-"
            point.compareRevenue = previousBucket?.revenue ?? 0
            point.compareOrders = previousBucket?.orders ?? 0
            point.compareTicket = previousBucket?.ticket ?? 0
        }
        points.push(point)
    }
    return points
}
