import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SalesKpiGrid, type SalesGrowth } from "../SalesKpiGrid"
import { SalesTrendChart } from "../SalesTrendChart"
import styles from "../SalesEditorial.module.css"
import type { SalesChartPoint } from "@/lib/sales-chart-series"

const growth: SalesGrowth = { isPositive: true, formatted: "+12.4%", isZero: false }

function renderKpis(metric: "revenue" | "orders" | "ticket", isComparing = false) {
    return renderToStaticMarkup(
        <SalesKpiGrid
            currentItems={12}
            avgOrdersPerDay={2}
            avgTicket={50}
            comparisonLabel="vs. período anterior"
            currentMargin={20}
            currentOrders={10}
            dateFilter="7dias"
            firstCardSubtitle="7 dias selecionados"
            isComparing={isComparing}
            marginGrowth={growth}
            netProfitCalc={400}
            ordersGrowth={growth}
            prevAvgTicket={45}
            prevKpisOrders={9}
            prevMargin={18}
            revenue={1000}
            revenueGrowth={growth}
            ticketGrowth={growth}
            chartMetric={metric}
            onChartMetricChange={() => {}}
        />,
    )
}

function kpiButton(html: string, kpi: string) {
    const match = html.match(new RegExp(`<button[^>]*data-kpi="${kpi}"[\\s\\S]*?</button>`))
    return match?.[0] ?? ""
}

const series: SalesChartPoint[] = [{
    date: "2026-12-01T00:00:00",
    formattedDate: "01/12",
    fullDateLabel: "01 de dez. de 2026",
    revenue: 1000,
    orders: 10,
    ticket: 100,
}]

describe("faixa de KPIs do dashboard de Vendas", () => {
    it("expõe as três métricas com série diária como botões acionáveis", () => {
        const html = renderKpis("orders")

        expect(html.match(/aria-pressed=/g)).toHaveLength(3)
        expect(html).toContain('aria-label="Exibir pedidos na evolução diária"')
        expect(html).toContain('aria-label="Exibir faturamento na evolução diária"')
        expect(html).toContain('aria-label="Exibir ticket médio na evolução diária"')
        expect(html).not.toContain('aria-label="Exibir margem na evolução diária"')
        expect(html).toContain(">Pedidos<")
        expect(html).not.toContain(">Vendas<")
    })

    it("marca apenas a métrica selecionada e exibe a bolinha roxa só nela", () => {
        const html = renderKpis("ticket")

        const selected = kpiButton(html, "ticket")
        expect(selected).toContain('aria-pressed="true"')
        expect(selected).toContain(`class="${styles.dot}"`)
        expect(kpiButton(html, "revenue")).toContain('aria-pressed="false"')
        expect(kpiButton(html, "revenue")).not.toContain(`class="${styles.dot}"`)
        expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    })

    it("mantém a faixa limpa sem variação quando não há comparação", () => {
        const html = renderKpis("revenue", false)

        expect(html).not.toContain("12,4%")
        expect(html).not.toContain(`${styles.badge}`)
        expect(html).toContain('title="Lucro líquido:')
    })

    it("mostra o badge de variação inline ao comparar", () => {
        const html = renderKpis("revenue", true)

        expect(html).toContain("12,4%")
        expect(html).toContain(styles.badgePositive)
        expect(html).toContain("Lucro líquido:")
    })
})

describe("gráfico de evolução segue a métrica selecionada", () => {
    it("troca título, legenda e rótulo acessível ao escolher ticket médio", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange=""
                formattedDateRange="01/12/2026"
                isComparing={false}
                metric="ticket"
            />,
        )

        expect(html).toContain('aria-label="Evolução diária de ticket médio"')
        expect(html).toContain("<h2")
        expect(html).toContain(">Ticket médio</h2>")
        expect(html).toContain("Ticket médio por dia")
        expect(html).toContain("01/12/2026")
    })

    it("oferece o toggle Linha/Barras com Linha selecionado por padrão", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="01/11/2026"
                formattedDateRange="01/12/2026"
                isComparing
                metric="revenue"
            />,
        )

        expect(html).toContain('title="Gráfico de linha"')
        expect(html).toContain('title="Gráfico de barras"')
        expect(html.match(/aria-pressed=/g)).toHaveLength(2)
        expect(html).toContain('aria-pressed="true" title="Gráfico de linha"')
        expect(html).toContain('aria-pressed="false" title="Gráfico de barras"')
        expect(html).toContain("01/11/2026")
    })

    it("expõe o botão Info como gatilho do modal de explicação", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="01/11/2026"
                formattedDateRange="01/12/2026"
                isComparing
                metric="revenue"
            />,
        )

        const infoButton = html.match(/<button[^>]*aria-label="Sobre o recorte de faturamento por dia · 01\/12\/2026"[\s\S]*?<\/button>/)?.[0] ?? ""
        expect(infoButton).toContain('aria-haspopup="dialog"')
        expect(infoButton).toContain('data-state="closed"')
        expect(infoButton).toContain('title="Faturamento por dia · 01/12/2026"')
    })
})

describe("gráfico de vendas em modo comparar", () => {
    const completeCoverage = {
        ordersTotal: 2,
        ordersWithHour: 2,
        ordersWithoutHour: 0,
        revenueWithoutHour: 0,
    }

    it("usa evolução por hora em datas individuais", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="19/12/2026"
                formattedDateRange="20/12/2026"
                isComparing
                metric="revenue"
                granularity="hour"
                hourlyCoverage={{ current: completeCoverage, previous: completeCoverage }}
            />,
        )

        expect(html).toContain('aria-label="Evolução por hora de faturamento"')
        expect(html).toContain('title="Faturamento por hora · 20/12/2026"')
        expect(html).not.toContain("Sem hora real dos pedidos")
        expect(html).not.toContain("Fora da série por hora")
    })

    it("expõe cobertura parcial de hora sem esconder a série real", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="19/12/2026"
                formattedDateRange="20/12/2026"
                isComparing
                metric="orders"
                granularity="hour"
                hourlyCoverage={{
                    current: { ordersTotal: 4, ordersWithHour: 3, ordersWithoutHour: 1, revenueWithoutHour: 70 },
                    previous: completeCoverage,
                }}
            />,
        )

        expect(html).toContain("Fora da série por hora")
        expect(html).toContain("1 pedido atual")
        expect(html).toContain("70,00")
        expect(html).toContain('role="status"')
        expect(html).not.toContain("Sem hora real dos pedidos")
    })

    it("bloqueia a comparação por hora quando falta a hora real no ERP", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="19/12/2026"
                formattedDateRange="20/12/2026"
                isComparing
                metric="revenue"
                granularity="hour"
                hourlyCoverage={{
                    current: { ordersTotal: 3, ordersWithHour: 0, ordersWithoutHour: 3, revenueWithoutHour: 500 },
                    previous: completeCoverage,
                }}
            />,
        )

        expect(html).toContain("Sem hora real dos pedidos")
        expect(html).toContain("nenhuma curva foi estimada")
        expect(html).not.toContain("Fora da série por hora")
    })

    it("usa evolução por dia do mês em comparações mensais", () => {
        const html = renderToStaticMarkup(
            <SalesTrendChart
                chartSeries={series}
                chartPalette={["#111", "#222", "#333"]}
                formattedCompareDateRange="01/11/2026 - 11/11/2026"
                formattedDateRange="01/12/2026 - 11/12/2026"
                isComparing
                metric="revenue"
                granularity="day_of_month"
            />,
        )

        expect(html).toContain('aria-label="Evolução por dia do mês de faturamento"')
        expect(html).toContain('title="Faturamento por dia do mês · 01/12/2026 - 11/12/2026"')
    })
})
