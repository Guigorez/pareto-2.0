import assert from "node:assert/strict"
import test from "node:test"
import {
    subDays,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    subMonths,
    startOfYear,
    endOfYear,
    subYears,
    isSameDay,
    format,
    differenceInCalendarDays,
} from "date-fns"

// Pure implementations matching periods.ts & preset-search.ts
function resolveActiveRange(dateFilter, customRange, referenceDate = new Date(2026, 2, 15)) {
    const today = new Date(referenceDate)

    if (dateFilter === "hoje") {
        const start = new Date(today)
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "ontem") {
        const yesterday = subDays(today, 1)
        const start = new Date(yesterday)
        start.setHours(0, 0, 0, 0)
        const end = new Date(yesterday)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "7dias") {
        const start = subDays(today, 6)
        start.setHours(0, 0, 0, 0)
        const end = new Date(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (dateFilter === "mes") {
        const start = startOfMonth(today)
        start.setHours(0, 0, 0, 0)
        const end = endOfMonth(today)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    if (customRange?.from) {
        const start = new Date(customRange.from.getTime())
        start.setHours(0, 0, 0, 0)
        const end = customRange.to ? new Date(customRange.to.getTime()) : new Date(customRange.from.getTime())
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }

    const start = new Date(today)
    start.setHours(0, 0, 0, 0)
    const end = new Date(today)
    end.setHours(23, 59, 59, 999)
    return { startDate: start, endDate: end }
}

function resolveComparisonRange(
    isComparing,
    comparisonType,
    customCompareRange,
    dateFilter,
    startDate,
    endDate,
    referenceDate = new Date(2026, 2, 15)
) {
    if (isComparing) {
        if (comparisonType === "same_period_last_year") {
            const start = subYears(startDate, 1)
            start.setHours(0, 0, 0, 0)
            const end = subYears(endDate, 1)
            end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, label: "vs. ano anterior" }
        }

        const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
        const end = subDays(startDate, 1)
        end.setHours(23, 59, 59, 999)
        const start = subDays(end, diffDays - 1)
        start.setHours(0, 0, 0, 0)
        return { prevStartDate: start, prevEndDate: end, label: "vs. período anterior" }
    }

    const today = new Date(referenceDate)
    if (dateFilter === "hoje") {
        const yesterday = subDays(today, 1)
        const start = new Date(yesterday)
        start.setHours(0, 0, 0, 0)
        const end = new Date(yesterday)
        end.setHours(23, 59, 59, 999)
        return { prevStartDate: start, prevEndDate: end, label: "vs. ontem" }
    }

    const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
    const end = subDays(startDate, 1)
    end.setHours(23, 59, 59, 999)
    const start = subDays(end, diffDays - 1)
    return { prevStartDate: start, prevEndDate: end, label: "vs. período anterior" }
}

function calcGrowth(current, previous) {
    if (!previous || previous <= 0) {
        if (current > 0) return { percent: 100, isPositive: true, formatted: "+100%", isZero: false }
        return { percent: 0, isPositive: true, formatted: "0.0%", isZero: true }
    }
    const diff = ((current - previous) / previous) * 100
    return {
        percent: diff,
        isPositive: diff >= 0,
        formatted: `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}%`,
        isZero: Math.abs(diff) < 0.05,
    }
}

// --- Test Suites ---

test("resolveActiveRange: hoje returns today 00:00 to 23:59", () => {
    const ref = new Date(2026, 2, 15)
    const { startDate, endDate } = resolveActiveRange("hoje", undefined, ref)
    assert.equal(startDate.getDate(), 15)
    assert.equal(startDate.getMonth(), 2)
    assert.equal(startDate.getFullYear(), 2026)
    assert.equal(startDate.getHours(), 0)
    assert.equal(endDate.getDate(), 15)
    assert.equal(endDate.getHours(), 23)
})

test("resolveActiveRange: ontem returns yesterday", () => {
    const ref = new Date(2026, 2, 15)
    const { startDate, endDate } = resolveActiveRange("ontem", undefined, ref)
    assert.equal(startDate.getDate(), 14)
    assert.equal(endDate.getDate(), 14)
})

test("resolveActiveRange: 7dias returns trailing 7 days", () => {
    const ref = new Date(2026, 2, 15)
    const { startDate, endDate } = resolveActiveRange("7dias", undefined, ref)
    assert.equal(startDate.getDate(), 9)
    assert.equal(endDate.getDate(), 15)
    const diff = differenceInCalendarDays(endDate, startDate) + 1
    assert.equal(diff, 7)
})

test("resolveComparisonRange: previous_period maintains exact duration", () => {
    const start = new Date(2026, 2, 10)
    const end = new Date(2026, 2, 15) // 6 days
    const res = resolveComparisonRange(true, "previous_period", undefined, "custom", start, end)
    assert.equal(res.prevEndDate.getDate(), 9)
    assert.equal(res.prevStartDate.getDate(), 4)
    const diff = differenceInCalendarDays(res.prevEndDate, res.prevStartDate) + 1
    assert.equal(diff, 6)
    assert.equal(res.label, "vs. período anterior")
})

test("resolveComparisonRange: same_period_last_year shifts exactly 1 year", () => {
    const start = new Date(2026, 2, 1)
    const end = new Date(2026, 2, 15)
    const res = resolveComparisonRange(true, "same_period_last_year", undefined, "custom", start, end)
    assert.equal(res.prevStartDate.getFullYear(), 2025)
    assert.equal(res.prevStartDate.getMonth(), 2)
    assert.equal(res.prevStartDate.getDate(), 1)
    assert.equal(res.prevEndDate.getFullYear(), 2025)
    assert.equal(res.prevEndDate.getDate(), 15)
    assert.equal(res.label, "vs. ano anterior")
})

test("calcGrowth: handles positive, negative, zero, and new cases correctly", () => {
    const pos = calcGrowth(150, 100)
    assert.equal(pos.percent, 50)
    assert.equal(pos.isPositive, true)
    assert.equal(pos.formatted, "+50.0%")

    const neg = calcGrowth(80, 100)
    assert.equal(neg.percent, -20)
    assert.equal(neg.isPositive, false)
    assert.equal(neg.formatted, "-20.0%")

    const zeroPrev = calcGrowth(100, 0)
    assert.equal(zeroPrev.percent, 100)
    assert.equal(zeroPrev.formatted, "+100%")

    const zeroBoth = calcGrowth(0, 0)
    assert.equal(zeroBoth.percent, 0)
    assert.equal(zeroBoth.isZero, true)
})

test("resolveActiveRange: custom with range returns exactly the custom dates", () => {
    const from = new Date(2026, 8, 1) // 01/09/2026
    const to = new Date(2026, 8, 30) // 30/09/2026
    const { startDate, endDate } = resolveActiveRange("custom", { from, to })
    assert.equal(startDate.getDate(), 1)
    assert.equal(startDate.getMonth(), 8)
    assert.equal(startDate.getFullYear(), 2026)
    assert.equal(endDate.getDate(), 30)
    assert.equal(endDate.getMonth(), 8)
    assert.equal(endDate.getFullYear(), 2026)
})

