'use client'
import { BareButton } from "@/components/ui/button"

import React, { useState, useMemo, useEffect } from "react"
import dynamic from "next/dynamic"
import { AlertCircle, Search, X } from "lucide-react"
import { DateRange } from "react-day-picker"
import { differenceInCalendarDays } from "date-fns"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Spinner } from "@/components/ui/spinner"
import { Input } from "@/components/ui/input"
import { SalesDashboardSkeleton } from "@/components/skeletons/SalesDashboardSkeleton"
import { SalesKpiGrid } from "@/components/modules/sales/SalesKpiGrid"
import { SalesProductsTable } from "@/components/modules/sales/SalesProductsTable"
import { useSandbox } from "@/providers/SandboxProvider"
import { useUserContext } from "@/context/UserContext"
import { useDebounce } from "@/hooks/use-debounce"
import { buildSalesChartSeries } from "@/lib/sales-chart-series"
import { cn } from "@/lib/utils"
import { buildLocationPipelineData } from "@/features/sales-dashboard/location"
import { SalesDistributionCard } from "@/features/sales-dashboard/components/SalesDistributionCard"
import { ChannelFilterMenu } from "@/features/sales-dashboard/components/ChannelFilterMenu"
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
    formatLocationCityName,
    searchPresets,
    exportDashboardToExcel,
    exportDashboardToImage,
    BRAZIL_STATES_MAP,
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
            <div className={cn(styles.panel, "min-h-80 flex items-center justify-center text-xs text-muted-foreground")}>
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
        if (!isComparing) return formattedDateRange
        return `${formattedDateRange} vs. ${formattedCompareRange}`
    }, [isComparing, formattedDateRange, formattedCompareRange])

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
    useEffect(() => {
        if (data && !isPlaceholderData && (channelCatalog.source !== data || channelCatalog.scope !== activeCompanySlug)) {
            const incoming = (data.channel_performance || []).map((channel) => channel.channel_name.trim()).filter(Boolean)
            const known = channelCatalog.scope === activeCompanySlug ? channelCatalog.names : []
            const names = [...new Map([...known, ...incoming].map((name) => [name.toUpperCase(), name])).values()].sort((a, b) => a.localeCompare(b, "pt-BR"))
            setChannelCatalog({ scope: activeCompanySlug, names, source: data })
        }
    }, [data, isPlaceholderData, activeCompanySlug, channelCatalog.source, channelCatalog.scope, channelCatalog.names])

    // Export Handlers
    const handleExportExcel = () => {
        if (data) exportDashboardToExcel(data, currentFilterLabel)
    }
    const handleExportImage = () => {
        exportDashboardToImage("dashboard-content")
    }

    // KPI Metrics calculation
    const kpis = data?.kpis
    const prevKpis = previous?.kpis || currentMonth?.kpis

    const revenue = kpis?.total_revenue || 0
    const prevRevenue = prevKpis?.total_revenue || 0
    const revenueGrowth = calcGrowth(revenue, prevRevenue)

    const currentOrders = kpis?.total_orders || 0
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
    const chartSeries = useMemo(() => {
        return buildSalesChartSeries(
            data?.kpi_series?.total_revenue || [],
            data?.kpi_series?.total_orders || [],
            previous?.kpi_series?.total_revenue || [],
            previous?.kpi_series?.total_orders || [],
            isComparing,
        )
    }, [data?.kpi_series, previous?.kpi_series, isComparing])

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
                <div className={cn(styles.panel, styles.error)}>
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
        <div id="dashboard-content" className={styles.dashboard}>
            <div className={styles.content}>
                <header className={styles.pageHeader}>
                    <div>
                        <div className="flex items-center gap-3 flex-wrap">
                            <h1 className={styles.title}>Vendas</h1>
                            {isUpdating && <span className={styles.updating} role="status"><Spinner size="xs" />Atualizando dados…</span>}
                        </div>
                    </div>
                    <div className={styles.toolbar}>
                        <div className={styles.filters}>
                            <div className={styles.search}>
                                <Search aria-hidden="true" />
                                <Input
                                    aria-label="Filtrar toda a página por produto ou SKU"
                                    placeholder="Buscar produto ou SKU"
                                    value={productSearch}
                                    onChange={(event) => setProductSearch(event.target.value)}
                                />
                                {productSearch && <BareButton type="button" aria-label="Limpar busca de produto" onClick={() => setProductSearch("")}><X className="size-3.5" /></BareButton>}
                            </div>
                            <ChannelFilterMenu channels={channelOptions} selectedChannels={selectedChannels} onToggleChannel={handleToggleChannel} onClearChannels={handleClearChannels} />
                        </div>
                        <div data-slot="page-actions" className={styles.actions}>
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
                        <ChartsVisibilityMenu
                            visibleCharts={visibleCharts}
                            onChange={setVisibleCharts}
                            onSetAll={(value) => setVisibleCharts({ trend: value, channels: value, location: value })}
                            size="sm"
                        />
                        <ExportMenu onExportExcel={handleExportExcel} onExportImage={handleExportImage} size="sm" />
                        </div>
                    </div>
                </header>

                {selectedChannels.length > 0 && (
                    <div className={styles.activeFilters} aria-label="Canais selecionados">
                        {selectedChannels.map((channel) => (
                            <span key={channel} className={styles.filterChip}>
                                {channel}
                                <BareButton type="button" aria-label={`Remover filtro do canal ${channel}`} onClick={() => handleToggleChannel(channel)}><X className="size-3" /></BareButton>
                            </span>
                        ))}
                        <BareButton type="button" className={styles.clearFilters} onClick={handleClearChannels}>Limpar canais</BareButton>
                    </div>
                )}

                <SalesKpiGrid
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
                />

                {(visibleCharts.trend || hasDistribution) && (
                    <div className={cn(styles.analysis, (!visibleCharts.trend || !hasDistribution) && styles.analysisSolo)}>
                        {visibleCharts.trend && (
                            <SalesTrendChart
                                chartSeries={chartSeries}
                                chartPalette={chartPalette}
                                formattedCompareDateRange={formattedCompareRange || ""}
                                formattedDateRange={formattedDateRange}
                                isComparing={isComparing}
                                isUpdating={isUpdating}
                            />
                        )}
                        {hasDistribution && (
                            <SalesDistributionCard
                                channels={channelPipelineData}
                                location={locationPipelineData}
                                showChannels={visibleCharts.channels}
                                showLocation={visibleCharts.location}
                                isUpdating={isUpdating}
                            />
                        )}
                    </div>
                )}

                <SalesProductsTable
                    key={JSON.stringify([startDate.getTime(), endDate.getTime(), debouncedProductSearch, selectedChannels])}
                    dataUpdatedAt={dataUpdatedAt}
                    endDate={endDate}
                    products={data.top_products || []}
                    startDate={startDate}
                    isUpdating={isUpdating}
                    productSearch={productSearch}
                    onProductSearchChange={setProductSearch}
                    hideSearch
                    selectedChannels={selectedChannels}
                />
            </div>
        </div>
    )
}
