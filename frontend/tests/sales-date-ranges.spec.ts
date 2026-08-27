import { expect, test } from "@playwright/test"
import { createPreviousSalesRange, createTrailingSalesRange } from "../src/lib/sales-date-ranges"
import { buildSalesChartSeries } from "../src/lib/sales-chart-series"

test.describe("sales date ranges", () => {
    const referenceDate = new Date(2026, 7, 27, 12, 30)

    test("creates exactly seven inclusive calendar days", () => {
        const range = createTrailingSalesRange(referenceDate, 7)

        expect(range.startDate).toEqual(new Date(2026, 7, 21, 0, 0, 0, 0))
        expect(range.endDate).toEqual(new Date(2026, 7, 27, 23, 59, 59, 999))
    })

    test("creates a same-size previous range without overlap", () => {
        const current = createTrailingSalesRange(referenceDate, 7)
        const previous = createPreviousSalesRange(current.startDate, 7)

        expect(previous.startDate).toEqual(new Date(2026, 7, 14, 0, 0, 0, 0))
        expect(previous.endDate).toEqual(new Date(2026, 7, 20, 23, 59, 59, 999))
        expect(previous.endDate.getTime()).toBeLessThan(current.startDate.getTime())
    })

    test("combines revenue and orders by date without dropping points", () => {
        const series = buildSalesChartSeries(
            [{ date: "2026-08-27T00:00:00", value: 100 }],
            [{ date: "2026-08-27T00:00:00", value: 2 }, { date: "2026-08-26T00:00:00", value: 1 }],
        )

        expect(series).toEqual([
            { date: "2026-08-27T00:00:00", formattedDate: "27/08", revenue: 100, orders: 2 },
            { date: "2026-08-26T00:00:00", formattedDate: "26/08", revenue: 0, orders: 1 },
        ])
    })
})
