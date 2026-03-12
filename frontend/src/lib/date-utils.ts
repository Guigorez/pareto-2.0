import { startOfYear, addDays, getMonth, format, startOfWeek, addWeeks, isSameMonth } from "date-fns"
import { ptBR } from "date-fns/locale"

interface Period {
    number: number
    label: string
    startDate: Date
    endDate: Date
    belongsTo: string // "janeiro-2026"
}

// Configuration: We need a reference point to calculate period numbers and alignment.
// Based on screenshot: Period 294 starts on 07/01/2026 (Wednesday).
// We can backtrack to find Period 1 or just use this as an anchor.
const ANCHOR_PERIOD = 294
const ANCHOR_DATE = new Date(2026, 0, 7) // Jan 7, 2026

export function getPeriodsForMonth(monthKey: string): Period[] {
    // monthKey format: "janeiro-2026" or "2026-02"
    let year: number
    let monthIndex: number

    if (monthKey.match(/^\d{4}-\d{2}$/)) {
        // Format YYYY-MM
        const [yearStr, monthStr] = monthKey.split("-")
        year = parseInt(yearStr)
        monthIndex = parseInt(monthStr) - 1 // 0-indexed
    } else {
        // Format MonthName-YYYY
        const [monthName, yearStr] = monthKey.split("-")
        year = parseInt(yearStr)
        monthIndex = [
            "janeiro", "fevereiro", "marco", "abril", "maio", "junho",
            "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
        ].indexOf(monthName.toLowerCase())
    }

    if (isNaN(year) || monthIndex === -1) return []

    const periods: Period[] = []

    // We need to find periods that belong to this month.
    // A period belongs to the month of its Start Date.

    // Strategy: Start from Anchor and move forward/backward to cover the target year.
    // For simplicity, let's generate periods for the whole target year + buffer.

    // Find approximate diff in weeks from anchor to target month
    // This is a naive iteration, but effective for the near future scope.

    let currentPeriodNum = ANCHOR_PERIOD
    let currentDate = new Date(ANCHOR_DATE)

    // Adjust to start of year to be safe, or just iterate from Anchor (Jan 2026)
    // If target is 2026, we are good.
    // If target is different, we might need loops. 
    // Let's assume 2025-2027 range for now.

    // Backtrack if needed (not implemented for simplicity unless requested)

    // Forward Loop
    // We will generate enough periods to cover the year
    for (let i = 0; i < 100; i++) {
        const start = new Date(currentDate)
        const end = addDays(start, 6)

        // Determine which month this period belongs to
        const pMonthIndex = getMonth(start)
        const pYear = start.getFullYear()

        // Match with requested month/year
        if (pMonthIndex === monthIndex && pYear === year) {
            periods.push({
                number: currentPeriodNum,
                label: `${format(start, "dd/MM")} - ${format(end, "dd/MM")}`,
                startDate: start,
                endDate: end,
                belongsTo: monthKey
            })
        }

        // Advance
        currentDate = addDays(currentDate, 7)
        currentPeriodNum++

        // Optimization: Stop if we are far past the month
        if (pYear > year || (pYear === year && pMonthIndex > monthIndex)) {
            break
        }
    }

    return periods
}

export function getCurrentPeriod(): number {
    const now = new Date()
    // Calculate difference in weeks from Anchor Date
    const diffTime = Math.abs(now.getTime() - ANCHOR_DATE.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    // This is rough, let's use difference in Calendar Weeks or just 7-day chunks.

    // Anchor: Jan 7, 2026 (Wed)
    // If now is Feb 7, 2026.

    // We can use differenceInCalendarWeeks from date-fns or just manual math
    const diffWeeks = Math.floor((now.getTime() - ANCHOR_DATE.getTime()) / (1000 * 60 * 60 * 24 * 7))

    return ANCHOR_PERIOD + diffWeeks
}
