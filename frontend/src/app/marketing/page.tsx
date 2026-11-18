"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import type { DashboardResponse } from "@/types/dashboard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  useAdsRangeGrid,
  type AdSpendWeeklyGrid,
} from "@/hooks/use-ads";
import { MarketplaceCalendar } from "@/components/modules/marketing/MarketplaceCalendar";
import { AdsFunnelChart } from "@/components/modules/marketing/AdsFunnelChart";
import { ShopeeAdsImportDialog } from "@/components/modules/marketing/ShopeeAdsImportDialog";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { DateRange as DayPickerDateRange } from "react-day-picker";
import { format } from "date-fns";
import { formatCurrency, formatNumber } from "@/lib/utils";
import {
  DateFilterPopover,
  type DateFilterApplyPayload,
  resolveActiveRange,
  resolveComparisonRange,
  formatDateRange,
  searchPresets,
  type ComparisonType,
  type DatePresetItem,
  type PeriodPresetKey,
} from "@/features/sales-dashboard";

const AdsWeeklyPlanner = dynamic(
  () => import("@/components/modules/sales/AdsWeeklyPlanner").then((module) => module.AdsWeeklyPlanner),
  {
    ssr: false,
    loading: () => <Skeleton className="h-56 md:h-96 w-full rounded-lg border border-border" />,
  },
);

import { calculateMarketingKpis } from "@/components/modules/marketing/marketing-metrics";
export type { DateRange } from "@/components/modules/marketing/marketing-metrics";

const EMPTY_ADS_GRID: AdSpendWeeklyGrid[] = [];

interface KpiVariation {
  text: string;
  isPositive: boolean;
}

function calcKpiVariation(current: number, previous: number, invertGood = false): KpiVariation | null {
  if (!previous || previous <= 0) {
    if (current > 0) return { text: "+100%", isPositive: !invertGood };
    return null;
  }
  const diff = ((current - previous) / previous) * 100;
  const isPositive = invertGood ? diff <= 0 : diff >= 0;
  return {
    text: `${diff >= 0 ? "+" : ""}${diff.toFixed(1).replace(".", ",")}%`,
    isPositive,
  };
}

export default function MarketingPage() {
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const syncViewport = () => setIsMobileViewport(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  const [dateFilter, setDateFilter] = useState<PeriodPresetKey>("hoje");
  const [customRange, setCustomRange] = useState<DayPickerDateRange | undefined>(
    undefined,
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonType, setComparisonType] = useState<ComparisonType>("previous_period");
  const [customCompareRange, setCustomCompareRange] = useState<
    DayPickerDateRange | undefined
  >(undefined);
  const [activeCalendarTab, setActiveCalendarTab] = useState<
    "primary" | "compare"
  >("primary");
  const [presetSearchTerm, setPresetSearchTerm] = useState("");
  const [isShopeeImportOpen, setIsShopeeImportOpen] = useState(false);

  const filteredPresets = useMemo(
    () => searchPresets(presetSearchTerm),
    [presetSearchTerm],
  );

  const handleSelectPreset = (preset: DatePresetItem) => {
    setDateFilter(preset.key);
    if (preset.from && preset.to) {
      setCustomRange({ from: preset.from, to: preset.to });
    } else {
      setCustomRange(undefined);
    }
    setPresetSearchTerm("");
    setCalendarOpen(false);
  };

  const handleCustomRangeChange = (range: DayPickerDateRange | undefined) => {
    setCustomRange(range);
    if (range?.from) {
      setDateFilter("custom");
    }
  };

  const handleApplyFilter = (payload: DateFilterApplyPayload) => {
    setDateFilter(payload.dateFilter);
    setCustomRange(payload.customRange);
    setIsComparing(payload.isComparing);
    setComparisonType(payload.comparisonType);
    setCustomCompareRange(payload.customCompareRange);
    setPresetSearchTerm("");
    setCalendarOpen(false);
  };

  const { startDate, endDate } = useMemo(
    () => resolveActiveRange(dateFilter, customRange),
    [dateFilter, customRange],
  );

  const formattedDateRange = useMemo(
    () => formatDateRange(startDate, endDate),
    [startDate, endDate],
  );

  const {
    prevStartDate,
    prevEndDate,
    comparisonLabel,
    formattedCompareRange,
  } = useMemo(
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
  );

  const triggerDateDisplay = useMemo(() => {
    if (!isComparing) {
      return formattedDateRange;
    }
    return `${formattedDateRange} vs. ${formattedCompareRange}`;
  }, [isComparing, formattedDateRange, formattedCompareRange]);

  const performanceRange = useMemo(() => {
    return {
      start: format(startDate, "yyyy-MM-dd"),
      end: format(endDate, "yyyy-MM-dd"),
    };
  }, [startDate, endDate]);

  const performanceQuery = useAdsRangeGrid(
    performanceRange.start,
    performanceRange.end,
  );
  const performanceGrid = performanceQuery.data ?? EMPTY_ADS_GRID;
  const isPerformanceLoading = performanceQuery.isLoading;
  const comparisonRange = useMemo(
    () => ({
      start: format(prevStartDate, "yyyy-MM-dd"),
      end: format(prevEndDate, "yyyy-MM-dd"),
    }),
    [prevStartDate, prevEndDate],
  );
  const salesQuery = useQuery({
    queryKey: ["ads-sales-summary", performanceRange.start, performanceRange.end],
    queryFn: async () => {
      const params = new URLSearchParams({ start_date: performanceRange.start, end_date: performanceRange.end, include_products: "false", include_previous: "false", include_month: "false" });
      const { data } = await api.get<DashboardResponse>(`/sales/dashboard?${params.toString()}`);
      return data;
    },
  });
  const salesRevenue = salesQuery.isError ? null : salesQuery.data?.kpis.total_revenue;
  const salesOrders = salesQuery.data?.kpis.total_orders;

  const comparisonQuery = useAdsRangeGrid(
    comparisonRange.start,
    comparisonRange.end,
    { enabled: true },
  );
  const isComparisonLoading = comparisonQuery.isLoading;

  const kpis = useMemo(
    () => calculateMarketingKpis(performanceGrid, performanceRange, salesRevenue),
    [performanceGrid, performanceRange, salesRevenue],
  );
  const comparisonGrid = comparisonQuery.data ?? EMPTY_ADS_GRID;
  const comparisonSalesQuery = useQuery({
    queryKey: ["ads-sales-summary", comparisonRange.start, comparisonRange.end],
    enabled: isComparing,
    queryFn: async () => {
      const params = new URLSearchParams({ start_date: comparisonRange.start, end_date: comparisonRange.end, include_products: "false", include_previous: "false", include_month: "false" });
      const { data } = await api.get<DashboardResponse>(`/sales/dashboard?${params.toString()}`);
      return data;
    },
  });
  const prevSalesRevenue = comparisonSalesQuery.isError ? null : comparisonSalesQuery.data?.kpis.total_revenue;
  const prevKpis = useMemo(() => {
    if (!isComparing) return null;
    return calculateMarketingKpis(comparisonGrid, comparisonRange, prevSalesRevenue);
  }, [isComparing, comparisonGrid, comparisonRange, prevSalesRevenue]);

  const spendVar = useMemo(() => {
    if (!isComparing || !prevKpis) return null;
    return calcKpiVariation(kpis.spend, prevKpis.spend, true);
  }, [isComparing, kpis.spend, prevKpis]);

  const adsRevenueVar = useMemo(() => {
    if (!isComparing || !prevKpis) return null;
    return calcKpiVariation(kpis.reportedAdsRevenue, prevKpis.reportedAdsRevenue, false);
  }, [isComparing, kpis.reportedAdsRevenue, prevKpis]);

  const ordersVar = useMemo(() => {
    if (!isComparing || !prevKpis) return null;
    return calcKpiVariation(kpis.orders, prevKpis.orders, false);
  }, [isComparing, kpis.orders, prevKpis]);
  const adsAvailable = !isPerformanceLoading && !performanceQuery.isError;
  const revenueShare = salesRevenue != null && salesRevenue > 0 && adsAvailable
    ? Math.min(100, Math.max(0, (kpis.reportedAdsRevenue / salesRevenue) * 100))
    : null;
  const adsOrdersShare = salesOrders != null && salesOrders > 0 && adsAvailable
    ? Math.min(100, Math.max(0, (kpis.orders / salesOrders) * 100))
    : null;

  return (
    <div className="relative overflow-hidden transition-colors">
      <div
        id="dashboard-content"
        className="relative z-10 text-foreground animate-page-enter bg-transparent rounded-xl min-w-0 w-full mx-auto"
      >
        {/* 1. Date Filter Bar & Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 flex-wrap mb-5 sm:mb-6">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Central de ADS
            </h1>
            {(isPerformanceLoading || isComparisonLoading) && (
              <Badge
                variant="info"
                className="gap-1.5 animate-in fade-in duration-200"
                role="status"
                aria-live="polite"
              >
                <Spinner size="xs" variant="primary" />
                <span>Atualizando dados...</span>
              </Badge>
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
              size="sm"
            />
          </div>
        </div>

        {/* 2. Grid de KPIs com Bases Explícitas e Planejado vs Realizado */}
        <div className="card-surface-elevated mb-5 overflow-hidden rounded-xl border border-border bg-card px-4 sm:mb-6 sm:px-5">
          <div className="grid grid-cols-1 divide-y divide-border xl:grid-cols-3 xl:divide-x xl:divide-y-0">
            {/* KPI 1: Faturamento Ads */}
            <section className="min-w-0 py-4 xl:px-5 xl:first:pl-0" aria-label="Faturamento via Ads">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-medium text-muted-foreground">Faturamento Shopee Ads</h2>
                {adsRevenueVar && (
                  <Badge
                    variant={adsRevenueVar.isPositive ? "success" : "warning"}
                    size="xs"
                    title={comparisonLabel}
                  >
                    {adsRevenueVar.isPositive ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                    {adsRevenueVar.text}
                  </Badge>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {adsAvailable ? formatCurrency(kpis.reportedAdsRevenue) : "—"}
                </span>
                <span className="text-xs text-muted-foreground">
                  de {salesRevenue != null ? formatCurrency(salesRevenue) : "—"} total
                </span>
              </div>
              {revenueShare != null ? (
                <div
                  className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label="Participação do faturamento via Ads"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={revenueShare}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${revenueShare}%` }}
                  />
                </div>
              ) : (
                <div className="mt-3 text-[11px] text-muted-foreground">
                  {adsAvailable && kpis.reportedAdsRevenue === 0 ? "Sem faturamento de Ads reportado no período" : ""}
                </div>
              )}
              <div className="mt-2 text-[10px] text-muted-foreground">
                Base: Faturamento direto Shopee Ads vs Faturamento Total Loja
              </div>
            </section>

            {/* KPI 2: Pedidos Ads */}
            <section className="min-w-0 py-4 xl:px-5" aria-label="Pedidos">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-medium text-muted-foreground">Pedidos via Ads</h2>
                {ordersVar && (
                  <Badge
                    variant={ordersVar.isPositive ? "success" : "warning"}
                    size="xs"
                    title={comparisonLabel}
                  >
                    {ordersVar.isPositive ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                    {ordersVar.text}
                  </Badge>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {adsAvailable ? formatNumber(kpis.orders) : "—"}
                </span>
                <span className="text-xs text-muted-foreground">
                  de {salesOrders != null ? formatNumber(salesOrders) : "—"} total
                </span>
              </div>
              {adsOrdersShare != null ? (
                <div
                  className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label="Participação dos pedidos via Ads"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={adsOrdersShare}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                    style={{ width: `${adsOrdersShare}%` }}
                  />
                </div>
              ) : (
                <div className="mt-3 text-[11px] text-muted-foreground">
                  {adsAvailable && kpis.orders === 0 ? "Sem pedidos diretos via Ads no período" : ""}
                </div>
              )}
              <div className="mt-2 text-[10px] text-muted-foreground">
                Base: Conversões atribuídas Shopee Ads vs Total de Pedidos da Operação
              </div>
            </section>

            {/* KPI 3: Investimento, Planejado vs Realizado, ACOS e TACOS */}
            <section className="min-w-0 py-4 xl:pl-5 xl:pr-0" aria-label="Investimento">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-medium text-muted-foreground">Investimento em Ads</h2>
                    {spendVar && (
                      <Badge
                        variant={spendVar.isPositive ? "success" : "danger"}
                        size="xs"
                        title={comparisonLabel}
                      >
                        {spendVar.isPositive ? <ArrowDownRight className="w-3 h-3 mr-0.5" /> : <ArrowUpRight className="w-3 h-3 mr-0.5" />}
                        {spendVar.text}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                    {adsAvailable ? formatCurrency(kpis.spend) : "—"}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {kpis.budget > 0 ? (
                      <span>
                        Planejado: <strong className="text-foreground">{formatCurrency(kpis.budget)}</strong>{" "}
                        ({((kpis.spend / kpis.budget) * 100).toFixed(0)}% executado)
                      </span>
                    ) : (
                      <span>Sem orçamento planejado fixado</span>
                    )}
                  </div>
                </div>

                <div className="w-[46%] min-w-28 shrink-0" aria-label="Índices de desempenho">
                  <div className="flex items-center justify-between gap-1 border-b border-border py-1.5">
                    <span className="text-[10px] text-muted-foreground" title="Investimento ÷ Receita atribuída reportada pela plataforma de Ads">
                      ACOS
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums">
                      {adsAvailable && kpis.acos !== null ? `${kpis.acos.toFixed(1).replace(".", ",")}%` : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 py-1.5">
                    <span className="text-[10px] text-muted-foreground" title="Investimento ÷ Faturamento Total da Operação (Vendas)">
                      TACOS
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums">
                      {adsAvailable && kpis.tacos !== null ? `${kpis.tacos.toFixed(1).replace(".", ",")}%` : "—"}
                    </span>
                  </div>
                  {!kpis.hasComparableTotalRevenue && adsAvailable && (
                    <div className="text-[9px] text-amber-600 dark:text-amber-400 text-right">
                      Faturamento total ausente no período
                    </div>
                  )}
                  <div className="text-[9px] text-muted-foreground/80 text-right mt-0.5">
                    ACOS: base Ads | TACOS: base Total
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
        <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] mb-6 sm:mb-8">
          <AdsFunnelChart grid={performanceGrid} range={performanceRange} loading={isPerformanceLoading} error={performanceQuery.isError} />
          <div className="relative h-full lg:min-h-[440px]">
            <div className="lg:absolute lg:inset-0">
              <MarketplaceCalendar className="h-full" />
            </div>
          </div>
        </div>
        <div className="mb-6 sm:mb-8 min-w-0">
          <CampaignTable
            dateRange={performanceRange}
            rangeGrid={performanceGrid}
            isRangeLoading={isPerformanceLoading}
          />
        </div>

        <ShopeeAdsImportDialog
          open={isShopeeImportOpen}
          onOpenChange={setIsShopeeImportOpen}
        />
      </div>
    </div>
  );
}

function CampaignTable({
  dateRange,
  rangeGrid,
  isRangeLoading,
}: {
  dateRange: { start: string; end: string };
  rangeGrid: AdSpendWeeklyGrid[];
  isRangeLoading: boolean;
}) {
  return (
    <AdsWeeklyPlanner
      dateRange={dateRange}
      rangeGrid={rangeGrid}
      isRangeLoading={isRangeLoading}
    />
  );
}
