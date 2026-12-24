'use client'
import { BareButton } from "@/components/ui/button"

import React, { useState, useMemo, useEffect } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion, type MotionProps } from "framer-motion"
import { AlertCircle, ArrowLeftRight, MessageSquare, X } from "lucide-react"
import { DateRange } from "react-day-picker"
import { differenceInCalendarDays, format } from "date-fns"
import { ptBR } from "date-fns/locale"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "sonner"
import { SalesDashboardSkeleton } from "@/components/skeletons/SalesDashboardSkeleton"
import { SalesKpiGrid } from "@/components/modules/sales/SalesKpiGrid"
import { SalesProductsTable } from "@/components/modules/sales/SalesProductsTable"
import { useSandbox } from "@/providers/SandboxProvider"
import { useUserContext } from "@/context/UserContext"
import { useDebounce } from "@/hooks/use-debounce"
import {
    buildSalesChartSeries,
    buildSalesDayOfMonthChartSeries,
    buildSalesHourlyChartSeries,
    buildSalesHourlyCoverage,
    resolveSalesChartGranularity,
} from "@/lib/sales-chart-series"
import type { SalesChartMetric } from "@/lib/sales-chart-series"
import { cn } from "@/lib/utils"
import { buildLocationPipelineData } from "@/features/sales-dashboard/location"
import { SalesDistributionCard } from "@/features/sales-dashboard/components/SalesDistributionCard"
import { ChannelFilterMenu } from "@/features/sales-dashboard/components/ChannelFilterMenu"
import { AURORA_EASE } from "@/components/aurora/AuroraMotion"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"

import {
    useSalesDashboard,
    ChartsVisibilityMenu,
    ExportMenu,
    DateFilterPopover,
    DateFilterApplyPayload,
    resolveActiveRange,
    resolveComparisonRange,
    formatDateRange,
    formatFilterLabel,
    calcGrowth,
    searchPresets,
    exportDashboardToExcel,
    exportDashboardToImage,
    MONTH_DATA_NOT_NEEDED_FILTERS,
    ComparisonType,
    DatePresetItem,
    PeriodPresetKey,
    VisibleChartsState,
    DashboardResponse,
} from "@/features/sales-dashboard"

const SalesTrendChart = dynamic(
    () => import("@/components/modules/sales/SalesTrendChart").then((m) => m.SalesTrendChart),
    {
        ssr: false,
        loading: () => (
            <div className={cn(styles.panel, "min-h-80 flex items-center justify-center text-xs text-muted-foreground motion-safe:animate-pulse-soft")}>
                Carregando evolução diária...
            </div>
        ),
    },
)

const DEFAULT_CHART_PALETTE = [
    "var(--sales-accent)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
]

export default function SalesPage() {
    const chartPalette = DEFAULT_CHART_PALETTE
    const reducedMotion = useReducedMotion() ?? false
    const enterMotion = (delay = 0): MotionProps => ({
        initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: reducedMotion ? { duration: 0 } : { duration: 0.42, ease: AURORA_EASE, delay },
    })
    const { scenario } = useSandbox()
    const { activeCompanySlug } = useUserContext()
    const [channelCatalog, setChannelCatalog] = useState<{ scope: typeof activeCompanySlug; names: string[]; source?: DashboardResponse }>({ scope: activeCompanySlug, names: [] })

    // Filters & Navigation State
    const [dateFilter, setDateFilter] = useState<PeriodPresetKey>("hoje")
    const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined)
    const [calendarOpen, setCalendarOpen] = useState(false)
    const [isComparing, setIsComparing] = useState(false)
    const [comparisonType, setComparisonType] = useState<ComparisonType>("previous_period")
    const [customCompareRange, setCustomCompareRange] = useState<DateRange | undefined>(undefined)
    const [activeCalendarTab, setActiveCalendarTab] = useState<"primary" | "compare">("primary")
    const [presetSearchTerm, setPresetSearchTerm] = useState("")
    const [isMobileViewport, setIsMobileViewport] = useState(false)

    // Product Search Filter State
    const [productSearch, setProductSearch] = useState("")
    const debouncedProductSearch = useDebounce(productSearch, 350)

    // Channel Filter State
    const [selectedChannels, setSelectedChannels] = useState<string[]>([])

    const handleToggleChannel = (channelName: string) => {
        const norm = channelName.trim().toUpperCase()
        setSelectedChannels((prev) => {
            const exists = prev.some((c) => c.trim().toUpperCase() === norm)
            if (exists) {
                return prev.filter((c) => c.trim().toUpperCase() !== norm)
            }
            return [...prev, channelName]
        })
    }

    const handleClearChannels = () => {
        setSelectedChannels([])
    }

    // Chart Visibility State
    const [visibleCharts, setVisibleCharts] = useState<VisibleChartsState>({
        trend: true,
        channels: true,
        location: true,
    })

    // Selected metric drives the daily evolution chart. The KPI cards below are
    // the actionable selectors, restoring the prototype's metric strip.
    const [chartMetric, setChartMetric] = useState<SalesChartMetric>("revenue")

    const handleChartMetricChange = (metric: SalesChartMetric) => {
        setChartMetric(metric)
        // Selecting a metric is an explicit request to read it; reveal the chart
        // when the user had hidden the trend panel.
        setVisibleCharts((prev) => (prev.trend ? prev : { ...prev, trend: true }))
    }

    useEffect(() => {
        const mediaQuery = window.matchMedia("(max-width: 767px)")
        const updateViewport = () => setIsMobileViewport(mediaQuery.matches)
        updateViewport()
        mediaQuery.addEventListener("change", updateViewport)
        return () => mediaQuery.removeEventListener("change", updateViewport)
    }, [])

    // Pure period calculations
    const { startDate, endDate } = useMemo(
        () => resolveActiveRange(dateFilter, customRange),
        [dateFilter, customRange],
    )

    const formattedDateRange = useMemo(
        () => formatDateRange(startDate, endDate),
        [startDate, endDate],
    )

    const currentFilterLabel = useMemo(
        () => formatFilterLabel(dateFilter, customRange),
        [dateFilter, customRange],
    )

    const { prevStartDate, prevEndDate, comparisonLabel, formattedCompareRange } = useMemo(
        () =>
            resolveComparisonRange(
                isComparing,
                comparisonType,
                customCompareRange,
                dateFilter,
                startDate,
                endDate,
            ),
        [isComparing, comparisonType, customCompareRange, dateFilter, startDate, endDate],
    )

    const triggerDateDisplay = useMemo(() => {
        if (isComparing) return `${formattedDateRange} vs. ${formattedCompareRange}`
        // Single-day presets read better as a friendly label ("Hoje, 11 dez")
        // than as the raw "14 Dez 2026" string.
        if (dateFilter === "hoje" || dateFilter === "ontem") {
            const dayMonth = format(startDate, "d MMM", { locale: ptBR }).replace(/\.$/, "")
            return `${dateFilter === "hoje" ? "Hoje" : "Ontem"}, ${dayMonth}`
        }
        return formattedDateRange
    }, [isComparing, dateFilter, startDate, formattedDateRange, formattedCompareRange])

    const filteredPresets = useMemo(
        () => searchPresets(presetSearchTerm),
        [presetSearchTerm],
    )

    const handleSelectPreset = (preset: DatePresetItem) => {
        setDateFilter(preset.key)
        if (preset.from && preset.to) {
            setCustomRange({ from: preset.from, to: preset.to })
        } else {
            setCustomRange(undefined)
        }
        setPresetSearchTerm("")
        setCalendarOpen(false)
    }

    const handleCustomRangeChange = (range: DateRange | undefined) => {
        setCustomRange(range)
        if (range?.from) {
            setDateFilter("custom")
        }
    }

    const handleApplyFilter = (payload: DateFilterApplyPayload) => {
        setDateFilter(payload.dateFilter)
        setCustomRange(payload.customRange)
        setIsComparing(payload.isComparing)
        setComparisonType(payload.comparisonType)
        setCustomCompareRange(payload.customCompareRange)
        setPresetSearchTerm("")
        setCalendarOpen(false)
    }

    // Unified 1-Request Data Fetching
    const shouldFetchMonthData = !MONTH_DATA_NOT_NEEDED_FILTERS.has(dateFilter)
    const { data, previous, currentMonth, dataUpdatedAt, isLoading, isFetching, isPlaceholderData, error } =
        useSalesDashboard({
            startDate,
            endDate,
            isComparing,
            prevStartDate,
            prevEndDate,
            includeMonth: shouldFetchMonthData,
            productSearch: debouncedProductSearch,
            channels: selectedChannels,
        })

    // Keep discovered options available when the filtered response contains only
    // the selected channels. A company's catalogue stays inside its own scope.
    if (data && !isPlaceholderData && (channelCatalog.source !== data || channelCatalog.scope !== activeCompanySlug)) {
        const incoming = (data.channel_performance || []).map((channel) => channel.channel_name.trim()).filter(Boolean)
        const known = channelCatalog.scope === activeCompanySlug ? channelCatalog.names : []
        const names = [...new Map([...known, ...incoming].map((name) => [name.toUpperCase(), name])).values()].sort((a, b) => a.localeCompare(b, "pt-BR"))
        setChannelCatalog({ scope: activeCompanySlug, names, source: data })
    }

    // Export Handlers
    const handleExportExcel = () => {
        if (data) exportDashboardToExcel(data, currentFilterLabel)
    }
    const [isCapturing, setIsCapturing] = useState(false)
    const handleExportImage = async () => {
        if (isCapturing) return
        setIsCapturing(true)
        try {
            await exportDashboardToImage("dashboard-content")
            toast.success("Imagem gerada. O download foi iniciado.")
        } catch (error) {
            console.error("Error generating image:", error)
            toast.error("Não foi possível capturar a imagem. Tente novamente.")
        } finally {
            setIsCapturing(false)
        }
    }

    // KPI Metrics calculation
    const kpis = data?.kpis
    const prevKpis = previous?.kpis || currentMonth?.kpis

    const revenue = kpis?.total_revenue || 0
    const prevRevenue = prevKpis?.total_revenue || 0
    const revenueGrowth = calcGrowth(revenue, prevRevenue)

    const currentOrders = kpis?.total_orders || 0
    const currentItems = kpis?.total_items ?? 0
    const prevOrders = prevKpis?.total_orders || 0
    const ordersGrowth = calcGrowth(currentOrders, prevOrders)

    const avgTicket = kpis?.average_ticket || (currentOrders > 0 ? revenue / currentOrders : 0)
    const prevAvgTicket = prevKpis?.average_ticket || (prevOrders > 0 ? prevRevenue / prevOrders : 0)
    const ticketGrowth = calcGrowth(avgTicket, prevAvgTicket)

    const currentMargin = kpis?.net_margin_percent ?? kpis?.gross_margin_percent ?? 0
    const prevMargin = prevKpis?.net_margin_percent ?? prevKpis?.gross_margin_percent ?? 0
    const marginGrowth = calcGrowth(currentMargin, prevMargin)

    const netProfitCalc = kpis?.net_profit || 0
    const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
    const avgOrdersPerDay = currentOrders / diffDays

    const firstCardSubtitle = useMemo(() => {
        const productTag = debouncedProductSearch ? " • Filtrado por produto" : ""
        let channelTag = ""
        if (selectedChannels.length === 1) {
            channelTag = ` • Canal: ${selectedChannels[0]}`
        } else if (selectedChannels.length > 1) {
            channelTag = ` • ${selectedChannels.length} canais: ${selectedChannels.join(", ")}`
        }
        if (dateFilter === "hoje" || dateFilter === "ontem") {
            const tags = `${productTag}${channelTag}`.replace(/^ • /, "")
            return tags
        }
        return `${diffDays} ${diffDays === 1 ? "dia" : "dias"} selecionados${productTag}${channelTag}`
    }, [dateFilter, diffDays, debouncedProductSearch, selectedChannels])

    // Chart Series
    const chartGranularity = useMemo(() => resolveSalesChartGranularity({
        isComparing,
        startDate,
        endDate,
        previousStartDate: prevStartDate,
        previousEndDate: prevEndDate,
        dateFilter,
    }), [isComparing, startDate, endDate, prevStartDate, prevEndDate, dateFilter])

    const chartSeries = useMemo(() => {
        if (chartGranularity === "hour") {
            return buildSalesHourlyChartSeries(
                data?.hourly_series?.total_revenue || [],
                data?.hourly_series?.total_orders || [],
                previous?.hourly_series?.total_revenue || [],
                previous?.hourly_series?.total_orders || [],
                isComparing,
                data?.hourly_series?.average_ticket || [],
                previous?.hourly_series?.average_ticket || [],
            )
        }
        if (chartGranularity === "day_of_month") {
            return buildSalesDayOfMonthChartSeries(
                data?.kpi_series?.total_revenue || [],
                data?.kpi_series?.total_orders || [],
                previous?.kpi_series?.total_revenue || [],
                previous?.kpi_series?.total_orders || [],
                isComparing,
                data?.kpi_series?.average_ticket || [],
                previous?.kpi_series?.average_ticket || [],
            )
        }
        return buildSalesChartSeries(
            data?.kpi_series?.total_revenue || [],
            data?.kpi_series?.total_orders || [],
            previous?.kpi_series?.total_revenue || [],
            previous?.kpi_series?.total_orders || [],
            isComparing,
            data?.kpi_series?.average_ticket || [],
            previous?.kpi_series?.average_ticket || [],
        )
    }, [data?.kpi_series, data?.hourly_series, previous?.kpi_series, previous?.hourly_series, isComparing, chartGranularity])

    const hourlyCoverage = useMemo(() => {
        if (chartGranularity !== "hour") return undefined
        return {
            current: buildSalesHourlyCoverage(data?.hourly_series),
            previous: buildSalesHourlyCoverage(previous?.hourly_series),
        }
    }, [chartGranularity, data?.hourly_series, previous?.hourly_series])

    // Channel Pipeline
    const channelPerformance = data?.channel_performance
    const channelPipelineData = useMemo(() => {
        if (!channelPerformance || channelPerformance.length === 0) return []
        const totalChannelRevenue = channelPerformance.reduce((acc, c) => acc + (c.revenue || 0), 0)
        return channelPerformance.map((c, index) => {
            const share = totalChannelRevenue > 0 ? (c.revenue / totalChannelRevenue) * 100 : (c.share_percent || 0)
            const color = DEFAULT_CHART_PALETTE[index % DEFAULT_CHART_PALETTE.length]
            return {
                name: c.channel_name,
                revenue: c.revenue,
                orders: c.volume || 0,
                share,
                color,
            }
        })
    }, [channelPerformance])

    // Location Pipeline
    const cityPerformance = data?.city_performance
    const statePerformance = data?.state_performance
    const totalRealRevenue = data?.kpis?.total_revenue || 0

    const locationPipelineData = useMemo(() => {
        return buildLocationPipelineData(cityPerformance, statePerformance, totalRealRevenue, DEFAULT_CHART_PALETTE)
    }, [cityPerformance, statePerformance, totalRealRevenue])

    if (isLoading || scenario === "skeleton") {
        return <div className={styles.dashboard}><SalesDashboardSkeleton /></div>
    }

    if (error || !data) {
        return (
            <div className={styles.dashboard}>
                <div className={cn(styles.panel, styles.error, "motion-safe:animate-enter-smooth")}>
                    <Alert variant="destructive" className="max-w-md mx-auto">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Erro ao carregar dados</AlertTitle>
                        <AlertDescription>Falha ao conectar com o servidor. Tente atualizar a página.</AlertDescription>
                    </Alert>
                </div>
            </div>
        )
    }

    const hasDistribution = visibleCharts.channels || visibleCharts.location
    const isUpdating = isFetching || isPlaceholderData
    const channelOptions = [...new Set([
        ...(channelCatalog.scope === activeCompanySlug ? channelCatalog.names : []),
        ...channelPipelineData.map((channel) => channel.name),
        ...selectedChannels,
    ])].sort((a, b) => a.localeCompare(b, "pt-BR"))

    return (
        <div id="dashboard-content" className={styles.dashboard} data-aurora-full-bleed="true">
            <header className={styles.coast}>
                <motion.div
                    className={styles.coastVista}
                    aria-hidden="true"
                    initial={{ opacity: 0, scale: reducedMotion ? 1 : 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={reducedMotion ? { duration: 0 } : { duration: 0.76, ease: AURORA_EASE }}
                >
                    <div style={{ backgroundImage: "url(/aurora/paisagens/vendas-claro.svg)" }} />
                    <div style={{ backgroundImage: "url(/aurora/paisagens/vendas-escuro.svg)" }} />
                </motion.div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <motion.div
                        className={styles.coastTitle}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: AURORA_EASE, delay: 0.04 }}
                    >
                        <h1>Vendas</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=comercial"
                            className={cn(styles.teamButton, "group")}
                            title="Conversar em #comercial"
                            aria-label="Conversar no canal comercial em Tarefas"
                        >
                            <MessageSquare
                                className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6 group-active:scale-90 motion-reduce:transition-none motion-reduce:transform-none"
                                aria-hidden="true"
                            />
                            <span>comercial</span>
                        </Link>
                        <AnimatePresence initial={false}>
                            {isUpdating && (
                                <motion.span
                                    key="sales-updating"
                                    className={styles.updating}
                                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -4 }}
                                    transition={reducedMotion ? { duration: 0 } : { duration: 0.22, ease: AURORA_EASE }}
                                >
                                    <Spinner size="xs" variant="current" />
                                    Atualizando…
                                </motion.span>
                            )}
                        </AnimatePresence>
                    </motion.div>

                    <motion.div
                        className={styles.coastTools}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: AURORA_EASE, delay: 0.1 }}
                    >
                        <div className={styles.coastDateFilter}>
                            <DateFilterPopover
                                open={calendarOpen}
                                onOpenChange={setCalendarOpen}
                                triggerDateDisplay={triggerDateDisplay}
                                dateFilter={dateFilter}
                                customRange={customRange}
                                onSelectPreset={handleSelectPreset}
                                onCustomRangeChange={handleCustomRangeChange}
                                isComparing={isComparing}
                                onComparingChange={setIsComparing}
                                comparisonType={comparisonType}
                                onComparisonTypeChange={setComparisonType}
                                customCompareRange={customCompareRange}
                                onCustomCompareRangeChange={setCustomCompareRange}
                                presetSearchTerm={presetSearchTerm}
                                onPresetSearchChange={setPresetSearchTerm}
                                filteredPresets={filteredPresets}
                                activeCalendarTab={activeCalendarTab}
                                onActiveCalendarTabChange={setActiveCalendarTab}
                                onApplyFilter={handleApplyFilter}
                                isMobileViewport={isMobileViewport}
                                size="sm"
                            />
                        </div>

                        <ChannelFilterMenu
                            channels={channelOptions}
                            selectedChannels={selectedChannels}
                            onToggleChannel={handleToggleChannel}
                            onClearChannels={handleClearChannels}
                            triggerClassName={styles.coastButton}
                        />

                        <BareButton
                            type="button"
                            aria-pressed={isComparing}
                            aria-label={isComparing ? "Desativar comparação com o período anterior" : "Comparar com o período anterior"}
                            onClick={() => setIsComparing((prev) => !prev)}
                            title="Comparar com o período anterior"
                            className={cn(styles.coastButton, "group", isComparing && styles.coastButtonToggled)}
                        >
                            <ArrowLeftRight
                                className="size-[15px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-active:scale-90 motion-reduce:transition-none motion-reduce:transform-none"
                                aria-hidden="true"
                            />
                            <span>Comparar</span>
                        </BareButton>

                        <ChartsVisibilityMenu
                            visibleCharts={visibleCharts}
                            onChange={setVisibleCharts}
                            onSetAll={(value) => setVisibleCharts({ trend: value, channels: value, location: value })}
                            iconOnly
                            triggerClassName={cn(styles.coastButton, styles.coastButtonSquare)}
                        />
                    </motion.div>
                </div>
            </header>

            <div className={styles.commercialBody}>
                <AnimatePresence initial={false}>
                    {selectedChannels.length > 0 && (
                        <motion.div
                            key="active-filters"
                            className={styles.activeFilters}
                            aria-label="Canais selecionados"
                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                            transition={reducedMotion ? { duration: 0 } : { duration: 0.24, ease: AURORA_EASE }}
                        >
                            {selectedChannels.map((channel, index) => (
                                <span
                                    key={channel}
                                    className={styles.filterChip}
                                    style={reducedMotion ? undefined : { animationDelay: `${Math.min(index, 6) * 32}ms` }}
                                >
                                    {channel}
                                    <BareButton type="button" aria-label={`Remover filtro do canal ${channel}`} onClick={() => handleToggleChannel(channel)}><X className="size-3" /></BareButton>
                                </span>
                            ))}
                            <BareButton type="button" className={styles.clearFilters} onClick={handleClearChannels}>Limpar canais</BareButton>
                        </motion.div>
                    )}
                </AnimatePresence>

                <motion.div {...enterMotion(0.08)}>
                    <SalesKpiGrid
                        currentItems={currentItems}
                        avgOrdersPerDay={avgOrdersPerDay}
                        avgTicket={avgTicket}
                        comparisonLabel={comparisonLabel}
                        currentMargin={currentMargin}
                        currentOrders={currentOrders}
                        dateFilter={dateFilter}
                        firstCardSubtitle={firstCardSubtitle}
                        isComparing={isComparing}
                        marginGrowth={marginGrowth}
                        netProfitCalc={netProfitCalc}
                        ordersGrowth={ordersGrowth}
                        prevAvgTicket={prevAvgTicket}
                        prevKpisOrders={prevKpis?.total_orders || prevKpis?.total_items || 0}
                        prevMargin={prevMargin}
                        revenue={revenue}
                        revenueGrowth={revenueGrowth}
                        ticketGrowth={ticketGrowth}
                        isUpdating={isUpdating}
                        chartMetric={chartMetric}
                        onChartMetricChange={handleChartMetricChange}
                    />
                </motion.div>

                {(visibleCharts.trend || hasDistribution) && (
                    <motion.div
                        className={cn(styles.analysis, (!visibleCharts.trend || !hasDistribution) && styles.analysisSolo)}
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reducedMotion ? { duration: 0 } : { duration: 0.46, ease: AURORA_EASE, delay: 0.14 }}
                    >
                        {visibleCharts.trend && (
                            <SalesTrendChart
                                chartSeries={chartSeries}
                                chartPalette={chartPalette}
                                formattedCompareDateRange={formattedCompareRange || ""}
                                formattedDateRange={formattedDateRange}
                                isComparing={isComparing}
                                metric={chartMetric}
                                granularity={chartGranularity}
                                hourlyCoverage={hourlyCoverage}
                                isUpdating={isUpdating}
                                isMobileViewport={isMobileViewport}
                            />
                        )}
                        {hasDistribution && (
                            <SalesDistributionCard
                                channels={channelPipelineData}
                                location={locationPipelineData}
                                showChannels={visibleCharts.channels}
                                showLocation={visibleCharts.location}
                                isUpdating={isUpdating}
                                selectedChannels={selectedChannels}
                                onSelectChannel={handleToggleChannel}
                            />
                        )}
                    </motion.div>
                )}

                <motion.div {...enterMotion(0.2)}>
                    <SalesProductsTable
                        dataUpdatedAt={dataUpdatedAt}
                        endDate={endDate}
                        products={data.top_products || []}
                        startDate={startDate}
                        isUpdating={isUpdating}
                        productSearch={productSearch}
                        onProductSearchChange={setProductSearch}
                        hideSearch={false}
                        selectedChannels={selectedChannels}
                        exportAction={
                            <ExportMenu
                                onExportExcel={handleExportExcel}
                                onExportImage={handleExportImage}
                                isCapturing={isCapturing}
                                iconOnly
                            />
                        }
                    />
                </motion.div>
            </div>
        </div>
    )
}
