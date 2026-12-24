"use client"

import { memo, useState } from "react"
import { useReducedMotion } from "framer-motion"
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { DotItemDotProps } from "recharts"
import { BarChart3, Info, LineChart } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { cn, formatCurrencyWithCents, formatNumber } from "@/lib/utils"
import type {
    SalesChartGranularity,
    SalesChartMetric,
    SalesChartPoint,
    SalesHourlyCoverage,
} from "@/lib/sales-chart-series"
import styles from "./SalesEditorial.module.css"

export const SALES_CHART_METRIC_LABELS: Record<SalesChartMetric, string> = {
    revenue: "Faturamento",
    orders: "Pedidos",
    ticket: "Ticket médio",
}

const SALES_CHART_GRANULARITY_COPY: Record<SalesChartGranularity, {
    ariaLabel: string
    byLabel: string
    seriesExplanation: string
}> = {
    day: {
        ariaLabel: "Evolução diária",
        byLabel: "por dia",
        seriesExplanation: "Os valores refletem a série diária retornada pelo servidor para os filtros ativos.",
    },
    hour: {
        ariaLabel: "Evolução por hora",
        byLabel: "por hora",
        seriesExplanation: "A série por hora usa somente a hora do pedido registrada no ERP; horas sem pedidos ficam zeradas e pedidos sem hora não são distribuídos.",
    },
    day_of_month: {
        ariaLabel: "Evolução por dia do mês",
        byLabel: "por dia do mês",
        seriesExplanation: "Os períodos são alinhados pelo dia do mês para comparar meses com quantidades diferentes de dias.",
    },
}

const SALES_CHART_METRIC_EXPLANATIONS: Record<SalesChartMetric, string> = {
    revenue: "Faturamento = soma do valor das vendas de cada período.",
    orders: "Pedidos = quantidade de pedidos registrados em cada período.",
    ticket: "Ticket médio = faturamento ÷ pedidos, calculado para cada período.",
}

type SalesChartMode = "line" | "bars"

function metricValue(point: SalesChartPoint, metric: SalesChartMetric): number {
    if (metric === "revenue") return point.revenue
    if (metric === "orders") return point.orders
    return point.ticket
}

function compareMetricValue(point: SalesChartPoint, metric: SalesChartMetric): number {
    if (metric === "revenue") return point.compareRevenue ?? 0
    if (metric === "orders") return point.compareOrders ?? 0
    return point.compareTicket ?? 0
}

function formatMetricValue(value: number, metric: SalesChartMetric): string {
    return metric === "orders" ? formatNumber(value) : formatCurrencyWithCents(value)
}

/** Eixo Y compacto, como no protótipo: `49 mil`, `12 mil`, `0` — sem repetir "R$ ". */
function formatAxisTick(value: number): string {
    if (Math.abs(value) >= 1000) {
        return `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
    }
    return formatNumber(value)
}

/**
 * Só o último ponto ganha marcador (anel translúcido + ponto central).
 * Com uma única leitura, esse ponto também é o último.
 */
function createTailDot(total: number) {
    return function TailDot({ cx, cy, index }: DotItemDotProps) {
        if (cx === undefined || cy === undefined) return null
        if (total > 1 && index !== total - 1) return null

        return (
            <g>
                <circle
                    className="animate-pulse-soft motion-reduce:animate-none"
                    style={{ transformBox: "fill-box", transformOrigin: "center" }}
                    cx={cx}
                    cy={cy}
                    r={9}
                    fill="var(--aurora-purple, #7753d9)"
                    fillOpacity={0.16}
                />
                <circle cx={cx} cy={cy} r={5} fill="var(--aurora-purple, #7753d9)" stroke="var(--aurora-canvas, #fff)" strokeWidth={2} />
            </g>
        )
    }
}

interface SalesTooltipPayload {
    payload?: SalesChartPoint
}

function SalesTooltip({ active, payload, isComparing, metric, granularity }: {
    active?: boolean
    payload?: SalesTooltipPayload[]
    isComparing: boolean
    metric: SalesChartMetric
    granularity: SalesChartGranularity
}) {
    const point = payload?.[0]?.payload
    if (!active || !point) return null

    const label = SALES_CHART_METRIC_LABELS[metric]
    const revenueRowLabel = granularity === "hour" ? "Faturamento na hora" : "Faturamento no dia"

    return (
        <div className={styles.tooltip}>
            <p className={styles.tooltipDate}>{point.fullDateLabel || point.formattedDate}</p>
            <div className={styles.tooltipRow}>
                <span>{label} · {point.currDateLabel || "atual"}</span>
                <strong>{formatMetricValue(metricValue(point, metric), metric)}</strong>
            </div>
            {isComparing && (
                <div className={styles.tooltipRow}>
                    <span>{label} · {point.prevDateLabel || "comparado"}</span>
                    <strong>{formatMetricValue(compareMetricValue(point, metric), metric)}</strong>
                </div>
            )}
            {metric !== "revenue" && (
                <div className={styles.tooltipRow}>
                    <span>{revenueRowLabel}</span>
                    <strong>{formatCurrencyWithCents(point.revenue)}</strong>
                </div>
            )}
        </div>
    )
}

interface SalesHourlyCoverageProp {
    current?: SalesHourlyCoverage
    previous?: SalesHourlyCoverage
}

function coverageBlocksSeries(coverage?: SalesHourlyCoverage): boolean {
    if (!coverage) return true
    return coverage.ordersTotal > 0 && coverage.ordersWithHour === 0
}

function describeMissingHourCoverage(
    period: "current" | "previous",
    coverage?: SalesHourlyCoverage,
): string | null {
    if (!coverage || coverage.ordersWithoutHour <= 0) return null
    const singular = coverage.ordersWithoutHour === 1
    const noun = singular ? "pedido" : "pedidos"
    const periodLabel = period === "current" ? (singular ? "atual" : "atuais") : "do período comparado"
    const revenue = coverage.revenueWithoutHour > 0
        ? ` (${formatCurrencyWithCents(coverage.revenueWithoutHour)})`
        : ""
    return `${coverage.ordersWithoutHour} ${noun} ${periodLabel}${revenue}`
}

interface SalesTrendChartProps {
    chartSeries: SalesChartPoint[]
    chartPalette: string[]
    formattedCompareDateRange: string
    formattedDateRange: string
    isComparing: boolean
    metric: SalesChartMetric
    granularity?: SalesChartGranularity
    hourlyCoverage?: SalesHourlyCoverageProp
    isUpdating?: boolean
    isMobileViewport?: boolean
}

export const SalesTrendChart = memo(function SalesTrendChart({
    chartSeries, formattedCompareDateRange, formattedDateRange, isComparing, metric,
    granularity = "day", hourlyCoverage, isUpdating = false, isMobileViewport = false,
}: SalesTrendChartProps) {
    const [chartMode, setChartMode] = useState<SalesChartMode>("line")
    const [infoOpen, setInfoOpen] = useState(false)
    const prefersReducedMotion = useReducedMotion() ?? false
    const animateChart = !prefersReducedMotion

    const metricLabel = SALES_CHART_METRIC_LABELS[metric]
    const isOrders = metric === "orders"
    const compareDataKey = metric === "revenue" ? "compareRevenue" : isOrders ? "compareOrders" : "compareTicket"
    const compareLabel = `${metricLabel} · ${formattedCompareDateRange || "período anterior"}`
    const granularityCopy = SALES_CHART_GRANULARITY_COPY[granularity]
    const hourlyBlocked = granularity === "hour"
        && Boolean(hourlyCoverage)
        && (
            coverageBlocksSeries(hourlyCoverage?.current)
            || (isComparing && coverageBlocksSeries(hourlyCoverage?.previous))
        )
    const hasData = chartSeries.length > 0 && !hourlyBlocked
    const tailDot = createTailDot(chartSeries.length)
    const missingCoverageParts = granularity === "hour" && !hourlyBlocked
        ? [
            describeMissingHourCoverage("current", hourlyCoverage?.current),
            describeMissingHourCoverage("previous", hourlyCoverage?.previous),
        ].filter((part): part is string => Boolean(part))
        : []
    const coverageNote = missingCoverageParts.length > 0
        ? `Fora da série por hora: ${missingCoverageParts.join(" e ")} sem hora registrada no ERP.`
        : null
    const metricExplanation = granularity === "day"
        ? SALES_CHART_METRIC_EXPLANATIONS[metric].replace("cada período", "cada dia do período")
        : granularity === "hour"
            ? SALES_CHART_METRIC_EXPLANATIONS[metric].replace("cada período", "cada hora")
            : SALES_CHART_METRIC_EXPLANATIONS[metric].replace("cada período", "cada dia do mês")

    return (
        <section className={styles.trend} aria-label={`${granularityCopy.ariaLabel} de ${metricLabel.toLowerCase()}`} aria-busy={isUpdating}>
            <div className={styles.head}>
                <h2 className={styles.title}>{metricLabel}</h2>
                <Dialog open={infoOpen} onOpenChange={setInfoOpen}>
                    <DialogTrigger asChild>
                        <button
                            type="button"
                            className={cn(styles.about, "transition-transform duration-150 ease-out active:scale-90 motion-reduce:active:scale-100")}
                            title={`${metricLabel} ${granularityCopy.byLabel} · ${formattedDateRange}`}
                            aria-label={`Sobre o recorte de ${metricLabel.toLowerCase()} ${granularityCopy.byLabel} · ${formattedDateRange}`}
                        >
                            <Info size={15} aria-hidden="true" />
                        </button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Sobre o gráfico · {metricLabel}</DialogTitle>
                            <DialogDescription className={styles.infoCopy}>
                                <span>
                                    Período atual: <strong>{formattedDateRange}</strong>.
                                </span>
                                {isComparing && (
                                    <span>
                                        Período comparado: <strong>{formattedCompareDateRange || "período anterior"}</strong>.
                                    </span>
                                )}
                                <span>{metricExplanation}</span>
                                <span>{granularityCopy.seriesExplanation}</span>
                                {coverageNote && <span>{coverageNote}</span>}
                            </DialogDescription>
                        </DialogHeader>
                    </DialogContent>
                </Dialog>
                {isUpdating && <Spinner size="xs" />}
                <div className={styles.headRight}>
                    <span className={styles.legend} title={formattedDateRange}>
                        <i className={styles.legendCurrent} aria-hidden="true" />
                        {isComparing && formattedDateRange.length > 14 ? "Período atual" : formattedDateRange}
                    </span>
                    {isComparing && (
                        <span className={styles.legend} title={formattedCompareDateRange || "Anterior"}>
                            <i className={styles.legendPrevious} aria-hidden="true" />
                            {(formattedCompareDateRange || "").length > 14 ? "Anterior" : (formattedCompareDateRange || "Anterior")}
                        </span>
                    )}
                    <div className={styles.choice} role="group" aria-label="Modo do gráfico">
                        <button
                            type="button"
                            className={cn(styles.choiceButton, "transition-[color,background-color,transform,box-shadow] duration-150 ease-out active:scale-90 motion-reduce:active:scale-100")}
                            aria-pressed={chartMode === "line"}
                            title="Gráfico de linha"
                            aria-label="Gráfico de linha"
                            onClick={() => setChartMode("line")}
                        >
                            <LineChart size={15} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className={cn(styles.choiceButton, "transition-[color,background-color,transform,box-shadow] duration-150 ease-out active:scale-90 motion-reduce:active:scale-100")}
                            aria-pressed={chartMode === "bars"}
                            title="Gráfico de barras"
                            aria-label="Gráfico de barras"
                            onClick={() => setChartMode("bars")}
                        >
                            <BarChart3 size={15} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </div>

            <div className={cn(styles.plot, "animate-enter-smooth motion-reduce:animate-none")}>
                {hourlyBlocked ? (
                    <EmptyState
                        size="sm"
                        title="Sem hora real dos pedidos"
                        description="A comparação por hora usa somente a hora registrada no ERP. Como um dos dias não tem essa informação, nenhuma curva foi estimada."
                    />
                ) : !hasData ? (
                    <EmptyState
                        size="sm"
                        title="Sem evolução disponível"
                        description="Nenhum dado neste período."
                    />
                ) : (
                    <ResponsiveContainer width="100%" height="100%" minHeight={210} initialDimension={{ width: 320, height: 240 }}>
                        <ComposedChart
                            data={chartSeries}
                            margin={{ top: 14, right: isMobileViewport ? 6 : 14, bottom: 4, left: 0 }}
                            barGap={2}
                            barCategoryGap="24%"
                            accessibilityLayer
                        >
                            {chartMode === "line" && (
                                <defs>
                                    <linearGradient id="auroraSalesShade" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="var(--aurora-purple, #7753d9)" stopOpacity={0.26} />
                                        <stop offset="100%" stopColor="var(--aurora-purple, #7753d9)" stopOpacity={0.01} />
                                    </linearGradient>
                                </defs>
                            )}
                            <CartesianGrid vertical={false} stroke="var(--aurora-line, #eae8ee)" strokeDasharray="3 4" />
                            <XAxis
                                dataKey="date"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fill: "var(--aurora-soft, #8a8696)", fontSize: 11 }}
                                dy={8}
                                minTickGap={isMobileViewport ? 20 : 28}
                                interval="preserveStartEnd"
                                tickFormatter={(date: string) => chartSeries.find((point) => point.date === date)?.formattedDate || date}
                            />
                            <YAxis
                                yAxisId="value"
                                width={54}
                                axisLine={false}
                                tickLine={false}
                                allowDecimals={!isOrders}
                                tick={{ fill: "var(--aurora-soft, #8a8696)", fontSize: 11 }}
                                tickFormatter={isMobileViewport ? value => formatAxisTick(value).replace(" ", "\u00a0") : formatAxisTick}
                            />
                            <Tooltip
                                content={<SalesTooltip isComparing={isComparing} metric={metric} granularity={granularity} />}
                                cursor={{ stroke: "var(--aurora-line, #eae8ee)", strokeDasharray: "4 4" }}
                                trigger={isMobileViewport ? "click" : "hover"}
                                wrapperStyle={{ outline: "none" }}
                                isAnimationActive={animateChart}
                                animationDuration={180}
                                animationEasing="ease-out"
                            />

                            {chartMode === "line" ? (
                                <>
                                    {isComparing && (
                                        <Line
                                            yAxisId="value"
                                            type="monotone"
                                            dataKey={compareDataKey}
                                            name={compareLabel}
                                            stroke="#c6bfd6"
                                            strokeWidth={1.7}
                                            strokeDasharray="5 5"
                                            dot={false}
                                            activeDot={false}
                                            isAnimationActive={animateChart}
                                            animationBegin={0}
                                            animationDuration={640}
                                            animationEasing="ease-out"
                                            className={styles.compareLine}
                                        />
                                    )}
                                    <Area
                                        yAxisId="value"
                                        type="monotone"
                                        dataKey={metric}
                                        name={metricLabel}
                                        stroke="var(--aurora-purple, #7753d9)"
                                        strokeWidth={2.6}
                                        fill="url(#auroraSalesShade)"
                                        dot={tailDot}
                                        activeDot={{ r: 5, fill: "var(--aurora-canvas, #fff)", stroke: "var(--aurora-purple, #7753d9)", strokeWidth: 2 }}
                                        isAnimationActive={animateChart}
                                        animationBegin={40}
                                        animationDuration={680}
                                        animationEasing="ease-out"
                                    />
                                </>
                            ) : (
                                <>
                                    {isComparing && (
                                        <Bar
                                            yAxisId="value"
                                            dataKey={compareDataKey}
                                            name={compareLabel}
                                            fill="var(--sales-prev-bar, #e3e0ec)"
                                            radius={[4, 4, 2, 2]}
                                            maxBarSize={isComparing ? 10 : 14}
                                            isAnimationActive={animateChart}
                                            animationBegin={0}
                                            animationDuration={520}
                                            animationEasing="ease-out"
                                        />
                                    )}
                                    <Bar
                                        yAxisId="value"
                                        dataKey={metric}
                                        name={metricLabel}
                                        fill="var(--aurora-purple, #7753d9)"
                                        radius={[4, 4, 2, 2]}
                                        maxBarSize={isComparing ? 10 : 14}
                                        isAnimationActive={animateChart}
                                        animationBegin={40}
                                        animationDuration={560}
                                        animationEasing="ease-out"
                                    />
                                </>
                            )}
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>
            {coverageNote && (
                <p className={styles.coverage} role="status">{coverageNote}</p>
            )}
        </section>
    )
})
