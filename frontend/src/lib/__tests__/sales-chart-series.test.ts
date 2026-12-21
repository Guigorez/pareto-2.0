import { describe, expect, it } from "vitest"
import {
    buildSalesChartSeries,
    buildSalesDayOfMonthChartSeries,
    buildSalesHourlyChartSeries,
    buildSalesHourlyCoverage,
    resolveSalesChartGranularity,
} from "../sales-chart-series"
import type { HourlySeries } from "@/types/dashboard"

const revenue = [
    { date: "2026-12-01T00:00:00", value: 1000 },
    { date: "2026-12-02T00:00:00", value: 0 },
]
const orders = [
    { date: "2026-12-01T00:00:00", value: 10 },
    { date: "2026-12-02T00:00:00", value: 0 },
]

describe("buildSalesChartSeries", () => {
    it("calcula ticket médio a partir de faturamento e pedidos", () => {
        const series = buildSalesChartSeries(revenue, orders)

        expect(series).toHaveLength(2)
        expect(series[0]).toMatchObject({ revenue: 1000, orders: 10, ticket: 100 })
        expect(series[1]).toMatchObject({ revenue: 0, orders: 0, ticket: 0 })
    })

    it("usa a série explícita de ticket médio quando disponível", () => {
        const series = buildSalesChartSeries(
            revenue,
            orders,
            [],
            [],
            false,
            [
                { date: "2026-12-01T00:00:00", value: 87.5 },
                { date: "2026-12-02T00:00:00", value: 0 },
            ],
        )

        expect(series[0].ticket).toBe(87.5)
        expect(series[1].ticket).toBe(0)
    })

    it("inclui ticket do período comparado", () => {
        const series = buildSalesChartSeries(
            revenue,
            orders,
            [{ date: "2026-11-01T00:00:00", value: 500 }],
            [{ date: "2026-11-01T00:00:00", value: 5 }],
            true,
            [{ date: "2026-12-01T00:00:00", value: 100 }],
            [{ date: "2026-11-01T00:00:00", value: 110 }],
        )

        expect(series[0]).toMatchObject({
            revenue: 1000,
            orders: 10,
            ticket: 100,
            compareRevenue: 500,
            compareOrders: 5,
            compareTicket: 110,
        })
        expect(series[1]).toMatchObject({ revenue: 0, orders: 0, ticket: 0, compareTicket: 0 })
    })

    it("mantém dias sem pedidos com ticket zero", () => {
        const series = buildSalesChartSeries([], [{ date: "2026-12-03T00:00:00", value: 4 }])

        expect(series[0]).toMatchObject({ revenue: 0, orders: 4, ticket: 0 })
    })
})

describe("granularidade do modo comparar", () => {
    const date = (year: number, month: number, day: number) => new Date(year, month - 1, day)

    it("compara datas individuais por hora", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 12, 20),
            endDate: date(2026, 12, 20),
            previousStartDate: date(2026, 12, 19),
            previousEndDate: date(2026, 12, 19),
            dateFilter: "hoje",
        })

        expect(granularity).toBe("hour")
    })

    it("compara meses por dia do mês", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 12, 1),
            endDate: date(2026, 12, 11),
            previousStartDate: date(2026, 11, 1),
            previousEndDate: date(2026, 11, 11),
            dateFilter: "mes",
        })

        expect(granularity).toBe("day_of_month")
    })

    it("mantém mês por dia do mês mesmo quando o mês tem apenas o dia 1", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 12, 1),
            endDate: date(2026, 12, 1),
            previousStartDate: date(2026, 11, 1),
            previousEndDate: date(2026, 11, 1),
            dateFilter: "mes",
        })

        expect(granularity).toBe("day_of_month")
    })

    it("reconhece intervalo mensal customizado alinhado pelo dia do mês", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 11, 1),
            endDate: date(2026, 11, 15),
            previousStartDate: date(2026, 10, 1),
            previousEndDate: date(2026, 10, 15),
            dateFilter: "custom",
        })

        expect(granularity).toBe("day_of_month")
    })

    it("mantém alinhamento diário em semanas e anos", () => {
        const week = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 12, 14),
            endDate: date(2026, 12, 20),
            previousStartDate: date(2026, 12, 7),
            previousEndDate: date(2026, 12, 13),
            dateFilter: "semana",
        })
        const year = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 1, 1),
            endDate: date(2026, 12, 31),
            previousStartDate: date(2025, 1, 1),
            previousEndDate: date(2025, 12, 31),
            dateFilter: "ano",
        })

        expect(week).toBe("day")
        expect(year).toBe("day")
    })

    it("não compara por hora quando só um dos lados é um único dia", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: true,
            startDate: date(2026, 12, 20),
            endDate: date(2026, 12, 20),
            previousStartDate: date(2026, 12, 1),
            previousEndDate: date(2026, 12, 7),
            dateFilter: "custom",
        })

        expect(granularity).toBe("day")
    })

    it("fora do modo comparar permanece diário", () => {
        const granularity = resolveSalesChartGranularity({
            isComparing: false,
            startDate: date(2026, 12, 20),
            endDate: date(2026, 12, 20),
            previousStartDate: date(2026, 12, 19),
            previousEndDate: date(2026, 12, 19),
            dateFilter: "hoje",
        })

        expect(granularity).toBe("day")
    })
})

describe("buildSalesHourlyChartSeries", () => {
    const hourDate = (day: string, hour: number) => `${day}T${String(hour).padStart(2, "0")}:00:00`

    it("alinha os dois dias pela hora real e preserva ticket e cobertura", () => {
        const series = buildSalesHourlyChartSeries(
            [
                { date: hourDate("2026-12-20", 9), value: 150 },
                { date: hourDate("2026-12-20", 14), value: 200 },
            ],
            [
                { date: hourDate("2026-12-20", 9), value: 2 },
                { date: hourDate("2026-12-20", 14), value: 1 },
            ],
            [
                { date: hourDate("2026-12-19", 9), value: 80 },
                { date: hourDate("2026-12-19", 20), value: 60 },
            ],
            [
                { date: hourDate("2026-12-19", 9), value: 1 },
                { date: hourDate("2026-12-19", 20), value: 1 },
            ],
            true,
            [],
            [
                { date: hourDate("2026-12-19", 9), value: 77 },
                { date: hourDate("2026-12-19", 20), value: 60 },
            ],
        )

        expect(series).toHaveLength(24)
        expect(series[9]).toMatchObject({
            formattedDate: "09h",
            revenue: 150,
            orders: 2,
            ticket: 75,
            compareRevenue: 80,
            compareOrders: 1,
            compareTicket: 77,
            currDateLabel: "20/12 09h",
            prevDateLabel: "19/12 09h",
        })
        expect(series[14]).toMatchObject({
            formattedDate: "14h",
            revenue: 200,
            orders: 1,
            ticket: 200,
            compareRevenue: 0,
            compareOrders: 0,
            compareTicket: 0,
        })
        expect(series[20]).toMatchObject({
            revenue: 0,
            orders: 0,
            ticket: 0,
            compareRevenue: 60,
            compareOrders: 1,
            compareTicket: 60,
        })
    })

    it("diferencia o ano nos rótulos quando compara o mesmo dia em anos diferentes", () => {
        const series = buildSalesHourlyChartSeries(
            [{ date: hourDate("2026-12-20", 9), value: 150 }],
            [{ date: hourDate("2026-12-20", 9), value: 2 }],
            [{ date: hourDate("2025-12-20", 9), value: 80 }],
            [{ date: hourDate("2025-12-20", 9), value: 1 }],
        )

        expect(series[9].currDateLabel).toBe("20/12/26 09h")
        expect(series[9].prevDateLabel).toBe("20/12/25 09h")
    })

    it("converte a cobertura de hora real sem inventar pedidos", () => {
        const coverage = buildSalesHourlyCoverage({
            total_revenue: [],
            total_orders: [],
            average_ticket: [],
            average_cost: [],
            orders_total: 4,
            orders_with_hour: 3,
            orders_without_hour: 1,
            revenue_without_hour: 70,
        } satisfies HourlySeries)

        expect(coverage).toEqual({
            ordersTotal: 4,
            ordersWithHour: 3,
            ordersWithoutHour: 1,
            revenueWithoutHour: 70,
        })
        expect(buildSalesHourlyCoverage(null)).toBeUndefined()
    })
})

describe("buildSalesDayOfMonthChartSeries", () => {
    it("alinha meses pelo dia do mês e zera dias ausentes no período comparado", () => {
        const series = buildSalesDayOfMonthChartSeries(
            [
                { date: "2026-12-01T00:00:00", value: 1000 },
                { date: "2026-12-31T00:00:00", value: 3100 },
            ],
            [
                { date: "2026-12-01T00:00:00", value: 10 },
                { date: "2026-12-31T00:00:00", value: 10 },
            ],
            [{ date: "2026-11-01T00:00:00", value: 500 }],
            [{ date: "2026-11-01T00:00:00", value: 5 }],
            true,
            [],
            [],
        )

        expect(series).toHaveLength(31)
        expect(series[0]).toMatchObject({
            formattedDate: "01",
            fullDateLabel: "Dia 01",
            revenue: 1000,
            orders: 10,
            ticket: 100,
            compareRevenue: 500,
            compareOrders: 5,
            compareTicket: 100,
            currDateLabel: "01/12",
            prevDateLabel: "01/11",
        })
        expect(series[30]).toMatchObject({
            formattedDate: "31",
            revenue: 3100,
            compareRevenue: 0,
            compareOrders: 0,
            compareTicket: 0,
            prevDateLabel: "-",
        })
    })

    it("limita o eixo aos dias existentes no mês atual", () => {
        const series = buildSalesDayOfMonthChartSeries(
            [{ date: "2026-12-01T00:00:00", value: 100 }],
            [{ date: "2026-12-01T00:00:00", value: 2 }],
            [
                { date: "2026-11-01T00:00:00", value: 50 },
                { date: "2026-11-30T00:00:00", value: 90 },
            ],
            [
                { date: "2026-11-01T00:00:00", value: 1 },
                { date: "2026-11-30T00:00:00", value: 3 },
            ],
        )

        expect(series).toHaveLength(1)
        expect(series[0]).toMatchObject({ revenue: 100, compareRevenue: 50 })
    })
})
