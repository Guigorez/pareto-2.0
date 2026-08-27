import { subDays } from "date-fns"

export interface SalesDateRange {
    startDate: Date
    endDate: Date
}

function startOfLocalDay(value: Date): Date {
    const result = new Date(value)
    result.setHours(0, 0, 0, 0)
    return result
}

function endOfLocalDay(value: Date): Date {
    const result = new Date(value)
    result.setHours(23, 59, 59, 999)
    return result
}

/** Returns an inclusive trailing range with exactly `dayCount` calendar days. */
export function createTrailingSalesRange(endDate: Date, dayCount: number): SalesDateRange {
    if (!Number.isInteger(dayCount) || dayCount < 1) {
        throw new RangeError("dayCount deve ser um inteiro positivo")
    }

    const end = endOfLocalDay(endDate)
    const start = startOfLocalDay(subDays(end, dayCount - 1))

    return { startDate: start, endDate: end }
}

/** Returns the immediately preceding, non-overlapping range with the same length. */
export function createPreviousSalesRange(currentStartDate: Date, dayCount: number): SalesDateRange {
    if (!Number.isInteger(dayCount) || dayCount < 1) {
        throw new RangeError("dayCount deve ser um inteiro positivo")
    }

    const previousEnd = endOfLocalDay(subDays(startOfLocalDay(currentStartDate), 1))
    const previousStart = startOfLocalDay(subDays(previousEnd, dayCount - 1))

    return { startDate: previousStart, endDate: previousEnd }
}
