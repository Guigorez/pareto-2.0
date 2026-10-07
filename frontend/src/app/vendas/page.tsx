'use client'

import React, { useState, useMemo, useEffect } from "react"
import dynamic from "next/dynamic"
import { AlertCircle, Loader2, X } from "lucide-react"
import { DateRange } from "react-day-picker"
import { differenceInCalendarDays } from "date-fns"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { SalesDashboardSkeleton } from "@/components/skeletons/SalesDashboardSkeleton"
import { SalesKpiGrid } from "@/components/modules/sales/SalesKpiGrid"
import { SalesProductsTable } from "@/components/modules/sales/SalesProductsTable"
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider"
import { useSandbox } from "@/providers/SandboxProvider"
import { useDebounce } from "@/hooks/use-debounce"
import { buildSalesChartSeries } from "@/lib/sales-chart-series"
import { cn } from "@/lib/utils"

import {
    useSalesDashboard,
    ChannelsCard,
    LocationCard,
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
} from "@/features/sales-dashboard"

const SalesTrendChart = dynamic(
    () => import("@/components/modules/sales/SalesTrendChart").then((m) => m.SalesTrendChart),
    {
        ssr: false,
        loading: () => (
            <div className="h-[240px] sm:h-[320px] w-full border border-border rounded-lg bg-card flex items-center justify-center text-xs text-muted-foreground">
                Carregando evolução diária...
            </div>
        ),
    },
)

export default function SalesPage() {
    const { chartPalette } = useThemeCustomizer()
    const { scenario } = useSandbox()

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

    const currentMargin = kpis?.gross_margin_percent || 0
    const prevMargin = prevKpis?.gross_margin_percent || 0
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
            const color = chartPalette[index % chartPalette.length]
            return {
                name: c.channel_name,
                revenue: c.revenue,
                orders: c.volume || 0,
                share,
                color,
            }
        })
    }, [channelPerformance, chartPalette])

    // Location Pipeline
    const cityPerformance = data?.city_performance
    const locationPipelineData = useMemo(() => {
        if (!cityPerformance || cityPerformance.length === 0) {
            return { stateSegments: [], cityItems: [] }
        }

        const totalCityRev = cityPerformance.reduce((acc, c) => acc + (c.revenue || 0), 0)
        const stateMap: Record<string, { revenue: number; orders: number; uf: string }> = {}

        cityPerformance.forEach((c) => {
            let uf = "Outros"
            if (c.uf) {
                uf = c.uf.trim().toUpperCase()
            } else if (c.city_name?.includes(",")) {
                uf = c.city_name.split(",")[1].trim().toUpperCase()
            }
            if (!stateMap[uf]) stateMap[uf] = { revenue: 0, orders: 0, uf }
            stateMap[uf].revenue += c.revenue || 0
            stateMap[uf].orders += c.orders_count || 0
        })

        const sortedStates = Object.values(stateMap).sort((a, b) => b.revenue - a.revenue)
        const stateSegments = sortedStates.map((st, index) => {
            const share = totalCityRev > 0 ? (st.revenue / totalCityRev) * 100 : 0
            const fullName = BRAZIL_STATES_MAP[st.uf] || st.uf
            const color = chartPalette[index % chartPalette.length]
            return {
                name: fullName,
                uf: st.uf,
                revenue: st.revenue,
                orders: st.orders,
                share,
                color,
            }
        })

        const topCities = [...cityPerformance].sort((a, b) => b.revenue - a.revenue).slice(0, 5)
        const cityItems = topCities.map((c, index) => {
            const share = totalCityRev > 0 ? (c.revenue / totalCityRev) * 100 : 0
            const color = chartPalette[index % chartPalette.length]
            let rawUf = c.uf || ""
            if (!rawUf && c.city_name?.includes(",")) {
                rawUf = c.city_name.split(",")[1].trim().toUpperCase()
            }
            return {
                name: formatLocationCityName(c.city_name),
                rawName: c.city_name,
                revenue: c.revenue,
                orders: c.orders_count || 0,
                share,
                color,
                uf: rawUf,
            }
        })

        return { stateSegments, cityItems }
    }, [cityPerformance, chartPalette])

    if (isLoading || scenario === "skeleton") {
        return <SalesDashboardSkeleton />
    }

    if (error || !data) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-background p-4 rounded-xl border border-border">
                <Alert variant="destructive" className="max-w-md bg-red-50 border-red-200 text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar com o servidor.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    const hasSideCards = visibleCharts.channels || visibleCharts.location
    const isUpdating = isFetching || isPlaceholderData

    return (
        <div className="relative overflow-hidden transition-colors">
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-background/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />

            <div id="dashboard-content" className="relative z-10 text-foreground animate-page-enter bg-transparent rounded-xl min-w-0 w-full mx-auto">
                {isUpdating && (
                    <div
                        role="status"
                        aria-label="Atualizando dados"
                        className="absolute -top-3 left-0 right-0 h-0.5 bg-primary/10 overflow-hidden z-20 rounded-full"
                    >
                        <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                    </div>
                )}
                {/* 1. Header Bar: Title, Date Filter, Visibility, Export */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 flex-wrap mb-5 sm:mb-6">
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground font-display">
                            Dashboard Comercial
                        </h1>
                        {isUpdating && (
                            <span
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20 shadow-xs animate-in fade-in duration-200"
                                role="status"
                                aria-live="polite"
                            >
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-primary" />
                                <span>Atualizando dados...</span>
                            </span>
                        )}
                    </div>

                    <div data-slot="page-actions" className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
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
                        />

                        <ChartsVisibilityMenu
                            visibleCharts={visibleCharts}
                            onChange={setVisibleCharts}
                            onSetAll={(val) =>
                                setVisibleCharts({ trend: val, channels: val, location: val })
                            }
                        />

                        <ExportMenu
                            onExportExcel={handleExportExcel}
                            onExportImage={handleExportImage}
                        />
                    </div>
                </div>

                {/* Active Filters Bar */}
                {(debouncedProductSearch || selectedChannels.length > 0) && (
                    <div className="flex items-center gap-2 flex-wrap mb-4 sm:mb-5 text-xs animate-in fade-in duration-200">
                        <span className="text-muted-foreground font-medium text-[11px] uppercase tracking-wider">
                            Filtros ativos:
                        </span>
                        {debouncedProductSearch && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary text-secondary-foreground border border-border text-xs shadow-2xs">
                                <span>Produto:</span>
                                <strong className="font-semibold text-foreground truncate max-w-[180px]">{debouncedProductSearch}</strong>
                                <button
                                    type="button"
                                    onClick={() => setProductSearch("")}
                                    className="ml-0.5 text-muted-foreground hover:text-foreground cursor-pointer rounded-full p-0.5"
                                    title="Remover filtro de produto"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </span>
                        )}
                        {selectedChannels.map((channel) => (
                            <span
                                key={channel}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs shadow-2xs"
                            >
                                <span>Canal:</span>
                                <strong className="font-semibold truncate max-w-[180px]">{channel}</strong>
                                <button
                                    type="button"
                                    onClick={() => handleToggleChannel(channel)}
                                    className="ml-0.5 text-primary/70 hover:text-primary cursor-pointer rounded-full p-0.5"
                                    title={`Remover filtro do canal ${channel}`}
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </span>
                        ))}
                        <button
                            type="button"
                            onClick={() => {
                                setProductSearch("")
                                setSelectedChannels([])
                            }}
                            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 ml-1 cursor-pointer transition-colors"
                        >
                            Limpar todos
                        </button>
                    </div>
                )}

                {/* 2. Standardized 4-Card Hero Row */}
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

                {/* 3. Desempenho de Vendas Line Chart */}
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

                {/* 4. Products Table + Side Cards (Canais & Localização) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 w-full mb-6 sm:mb-8 items-start">
                    <div className={cn("flex flex-col min-w-0", hasSideCards ? "lg:col-span-8" : "lg:col-span-12")}>
                        <SalesProductsTable
                            dataUpdatedAt={dataUpdatedAt}
                            endDate={endDate}
                            products={data.top_products || []}
                            startDate={startDate}
                            isUpdating={isUpdating}
                            productSearch={productSearch}
                            onProductSearchChange={setProductSearch}
                        />
                    </div>

                    {hasSideCards && (
                        <div className="lg:col-span-4 flex flex-col gap-4 sm:gap-6 min-w-0">
                            {visibleCharts.channels && (
                                <ChannelsCard
                                    channels={channelPipelineData}
                                    selectedChannels={selectedChannels}
                                    onToggleChannel={handleToggleChannel}
                                    onClearChannels={handleClearChannels}
                                    isUpdating={isUpdating}
                                />
                            )}
                            {visibleCharts.location && <LocationCard data={locationPipelineData} isUpdating={isUpdating} />}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
