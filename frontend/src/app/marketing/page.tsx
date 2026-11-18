"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import type { DashboardResponse } from "@/types/dashboard";
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Calendar as CalendarIcon,
  Check,
} from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { Spinner } from "@/components/ui/spinner";
import {
  useAdsRangeGrid,
  type AdSpendWeeklyGrid,
} from "@/hooks/use-ads";
import { MarketplaceCalendar } from "@/components/modules/marketing/MarketplaceCalendar";
import { AdsFunnelChart } from "@/components/modules/marketing/AdsFunnelChart";
import { ShopeeAdsImportDialog } from "@/components/modules/marketing/ShopeeAdsImportDialog";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { DateRange as DayPickerDateRange } from "react-day-picker";
import {
  addDays,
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
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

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

export interface DatePresetItem {
  label: string;
  key: string;
  from?: Date;
  to?: Date;
}

const BASE_DATE_PRESETS: DatePresetItem[] = [
  { label: "Semana atual", key: "semana" },
  { label: "Semana passada", key: "semana_passada" },
  { label: "Hoje", key: "hoje" },
  { label: "Ontem", key: "ontem" },
  { label: "Últimos 7 dias", key: "7dias" },
  { label: "Últimos 14 dias", key: "14dias" },
  { label: "Este mês", key: "mes" },
  { label: "Mês passado", key: "mes_passado" },
  { label: "Este ano", key: "ano" },
];

const MONTH_DEFINITIONS = [
  { name: "Janeiro", aliases: ["janeiro", "jan"], index: 0 },
  { name: "Fevereiro", aliases: ["fevereiro", "fev"], index: 1 },
  { name: "Março", aliases: ["marco", "março", "mar"], index: 2 },
  { name: "Abril", aliases: ["abril", "abr"], index: 3 },
  { name: "Maio", aliases: ["maio", "mai"], index: 4 },
  { name: "Junho", aliases: ["junho", "jun"], index: 5 },
  { name: "Julho", aliases: ["julho", "jul"], index: 6 },
  { name: "Agosto", aliases: ["agosto", "ago"], index: 7 },
  { name: "Setembro", aliases: ["setembro", "set"], index: 8 },
  { name: "Outubro", aliases: ["outubro", "out"], index: 9 },
  { name: "Novembro", aliases: ["novembro", "nov"], index: 10 },
  { name: "Dezembro", aliases: ["dezembro", "dez"], index: 11 },
];

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

  const [dateFilter, setDateFilter] = useState<string>("semana");
  const [customRange, setCustomRange] = useState<DayPickerDateRange | undefined>(
    undefined,
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonType, setComparisonType] = useState<
    "previous_period" | "same_period_last_year" | "custom"
  >("previous_period");
  const [customCompareRange, setCustomCompareRange] = useState<
    DayPickerDateRange | undefined
  >(undefined);
  const [activeCalendarTab, setActiveCalendarTab] = useState<
    "primary" | "compare"
  >("primary");
  const [presetSearchTerm, setPresetSearchTerm] = useState("");
  const [isShopeeImportOpen, setIsShopeeImportOpen] = useState(false);

  const filteredPresets = useMemo(() => {
    const rawTerm = presetSearchTerm.trim();
    if (!rawTerm) return BASE_DATE_PRESETS;

    const norm = normalizeSearchText(rawTerm);
    const todayDate = new Date();

    const list: DatePresetItem[] = [];
    const addedKeys = new Set<string>();

    const addPreset = (item: DatePresetItem) => {
      const keyTag = item.key.toLowerCase();
      const labelTag = item.label.toLowerCase();
      if (!addedKeys.has(keyTag) && !addedKeys.has(labelTag)) {
        addedKeys.add(keyTag);
        addedKeys.add(labelTag);
        list.push(item);
      }
    };

    if (
      [
        "hoje",
        "today",
        "dia atual",
        "dia presente",
        "atual",
      ].some((s) => norm.includes(s)) &&
      !norm.includes("mes") &&
      !norm.includes("ano") &&
      !norm.includes("semana")
    ) {
      addPreset({ label: "Hoje", key: "hoje" });
    }
    if (
      [
        "ontem",
        "yesterday",
        "dia anterior",
        "ultimo dia",
      ].some((s) => norm.includes(s))
    ) {
      addPreset({ label: "Ontem", key: "ontem" });
    }
    if (
      [
        "semana atual",
        "esta semana",
        "essa semana",
        "semana presente",
        "semana corrente",
        "semana",
      ].some((s) => norm.includes(s)) &&
      !norm.includes("passada") &&
      !norm.includes("anterior")
    ) {
      addPreset({ label: "Esta semana", key: "semana" });
    }
    if (
      [
        "semana passada",
        "ultima semana",
        "semana anterior",
      ].some((s) => norm.includes(s))
    ) {
      addPreset({ label: "Semana passada", key: "semana_passada" });
    }
    if (
      [
        "mes atual",
        "este mes",
        "esse mes",
        "mes presente",
        "mes corrente",
        "mes",
      ].some((s) => norm.includes(s)) &&
      !norm.includes("passado") &&
      !norm.includes("anterior") &&
      !norm.includes("retrasado")
    ) {
      addPreset({ label: "Este mês", key: "mes" });
    }
    if (
      [
        "mes passado",
        "ultimo mes",
        "mes anterior",
      ].some((s) => norm.includes(s))
    ) {
      addPreset({ label: "Mês passado", key: "mes_passado" });
    }
    if (
      [
        "ano atual",
        "este ano",
        "esse ano",
        "ano presente",
        "ano corrente",
        "ano",
      ].some((s) => norm.includes(s)) &&
      !norm.includes("passado") &&
      !norm.includes("anterior") &&
      !norm.includes("retrasado")
    ) {
      addPreset({ label: "Este ano", key: "ano" });
    }
    if (
      [
        "ano passado",
        "ultimo ano",
        "ano anterior",
      ].some((s) => norm.includes(s))
    ) {
      addPreset({ label: "Ano passado", key: "ano_passado" });
    }

    for (const m of MONTH_DEFINITIONS) {
      if (m.aliases.some((a) => norm.includes(a))) {
        const yearMatch = norm.match(/\b(20\d\d)\b/);
        const targetYear = yearMatch
          ? parseInt(yearMatch[1], 10)
          : todayDate.getFullYear();
        const mDate = new Date(targetYear, m.index, 1);
        const s = startOfMonth(mDate);
        s.setHours(0, 0, 0, 0);
        const e = endOfMonth(mDate);
        e.setHours(23, 59, 59, 999);
        addPreset({
          label: `${m.name} de ${targetYear}`,
          key: `month_${targetYear}_${m.index}`,
          from: s,
          to: e,
        });
      }
    }

    BASE_DATE_PRESETS.forEach((p) => {
      const normP = normalizeSearchText(p.label);
      if (normP.includes(norm) || norm.includes(normP)) {
        addPreset(p);
      }
    });

    return list;
  }, [presetSearchTerm]);

  const handleSelectPreset = (preset: DatePresetItem) => {
    if (preset.from && preset.to) {
      setCustomRange({ from: preset.from, to: preset.to });
      setDateFilter(preset.key);
      return;
    }
    setDateFilter(preset.key);
    setCustomRange(undefined);
  };

  const { startDate, endDate } = useMemo(() => {
    const todayDate = new Date();
    if (dateFilter === "hoje") {
      const start = new Date(todayDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(todayDate);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "ontem") {
      const yesterday = subDays(new Date(), 1);
      const start = new Date(yesterday);
      start.setHours(0, 0, 0, 0);
      const end = new Date(yesterday);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "semana") {
      const start = startOfWeek(new Date(), { weekStartsOn: 1 });
      start.setHours(0, 0, 0, 0);
      const end = addDays(start, 6);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "semana_passada") {
      const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 1 });
      const start = subDays(currentWeekStart, 7);
      start.setHours(0, 0, 0, 0);
      const end = subDays(currentWeekStart, 1);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "7dias" || dateFilter === "14dias" || dateFilter === "30dias") {
      const daysCount = dateFilter === "7dias" ? 7 : dateFilter === "14dias" ? 14 : 30;
      const start = subDays(new Date(), daysCount - 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(todayDate);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "mes") {
      const start = startOfMonth(new Date());
      start.setHours(0, 0, 0, 0);
      const end = endOfMonth(new Date());
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "mes_passado") {
      const prevMonth = subMonths(new Date(), 1);
      const start = startOfMonth(prevMonth);
      start.setHours(0, 0, 0, 0);
      const end = endOfMonth(prevMonth);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "ano") {
      const start = startOfYear(new Date());
      start.setHours(0, 0, 0, 0);
      const end = endOfYear(new Date());
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "ano_passado") {
      const prevYear = subYears(new Date(), 1);
      const start = startOfYear(prevYear);
      start.setHours(0, 0, 0, 0);
      const end = endOfYear(prevYear);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (customRange?.from) {
      const start = new Date(customRange.from);
      start.setHours(0, 0, 0, 0);
      const end = customRange.to
        ? new Date(customRange.to)
        : new Date(customRange.from);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    const start = startOfMonth(new Date());
    start.setHours(0, 0, 0, 0);
    const end = endOfMonth(new Date());
    end.setHours(23, 59, 59, 999);
    return { startDate: start, endDate: end };
  }, [dateFilter, customRange]);

  const formattedDateRange = useMemo(() => {
    if (!startDate || !endDate) return "Personalizar";
    const formatPart = (d: Date) => {
      const str = format(d, "dd MMM yyyy", { locale: ptBR });
      return str.replace(".", "").replace(/\b[a-z]/g, (c) => c.toUpperCase());
    };
    if (isSameDay(startDate, endDate)) {
      return formatPart(startDate);
    }
    return `${formatPart(startDate)} - ${formatPart(endDate)}`;
  }, [startDate, endDate]);

  const {
    prevStartDate,
    prevEndDate,
    comparisonLabel,
    formattedCompareDateRange,
  } = useMemo(() => {
    const todayDate = new Date();
    const formatPart = (d: Date) => {
      const str = format(d, "dd MMM yyyy", { locale: ptBR });
      return str.replace(".", "").replace(/\b[a-z]/g, (c) => c.toUpperCase());
    };
    const formatRange = (s: Date, e: Date) => {
      if (isSameDay(s, e)) return formatPart(s);
      return `${formatPart(s)} - ${formatPart(e)}`;
    };

    if (isComparing) {
      if (comparisonType === "same_period_last_year") {
        const start = subYears(startDate, 1);
        start.setHours(0, 0, 0, 0);
        const end = subYears(endDate, 1);
        end.setHours(23, 59, 59, 999);
        return {
          prevStartDate: start,
          prevEndDate: end,
          comparisonLabel: "vs. ano anterior",
          formattedCompareDateRange: formatRange(start, end),
        };
      }

      if (comparisonType === "custom" && customCompareRange?.from) {
        const start = new Date(customCompareRange.from);
        start.setHours(0, 0, 0, 0);
        const end = customCompareRange.to
          ? new Date(customCompareRange.to)
          : new Date(customCompareRange.from);
        end.setHours(23, 59, 59, 999);
        return {
          prevStartDate: start,
          prevEndDate: end,
          comparisonLabel: "vs. personalizado",
          formattedCompareDateRange: formatRange(start, end),
        };
      }

      const diffDays = Math.max(
        1,
        differenceInCalendarDays(endDate, startDate) + 1,
      );
      const end = subDays(startDate, 1);
      end.setHours(23, 59, 59, 999);
      const start = subDays(end, diffDays - 1);
      start.setHours(0, 0, 0, 0);
      return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: "vs. período anterior",
        formattedCompareDateRange: formatRange(start, end),
      };
    }

    if (dateFilter === "hoje") {
      const yesterday = subDays(todayDate, 1);
      const start = new Date(yesterday);
      start.setHours(0, 0, 0, 0);
      const end = new Date(yesterday);
      end.setHours(23, 59, 59, 999);
      return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: "vs. ontem",
        formattedCompareDateRange: "Ontem",
      };
    }

    if (dateFilter === "ontem") {
      const dayBefore = subDays(todayDate, 2);
      const start = new Date(dayBefore);
      start.setHours(0, 0, 0, 0);
      const end = new Date(dayBefore);
      end.setHours(23, 59, 59, 999);
      return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: "vs. dia anterior",
        formattedCompareDateRange: "Anteontem",
      };
    }

    if (dateFilter === "semana") {
      const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 1 });
      const prevWeekStart = subDays(currentWeekStart, 7);
      const start = new Date(prevWeekStart);
      start.setHours(0, 0, 0, 0);
      const end = subDays(currentWeekStart, 1);
      end.setHours(23, 59, 59, 999);
      return {
        prevStartDate: start,
        prevEndDate: end,
        comparisonLabel: "vs. semana anterior",
        formattedCompareDateRange: "Semana anterior",
      };
    }

    const start = startOfMonth(subMonths(todayDate, 1));
    start.setHours(0, 0, 0, 0);
    const end = endOfMonth(subMonths(todayDate, 1));
    end.setHours(23, 59, 59, 999);
    return {
      prevStartDate: start,
      prevEndDate: end,
      comparisonLabel: "vs. mês anterior",
      formattedCompareDateRange: "Mês anterior",
    };
  }, [
    isComparing,
    comparisonType,
    customCompareRange,
    dateFilter,
    startDate,
    endDate,
  ]);

  const triggerDateDisplay = useMemo(() => {
    if (!isComparing) {
      return formattedDateRange;
    }
    return `${formattedDateRange} vs. ${formattedCompareDateRange}`;
  }, [isComparing, formattedDateRange, formattedCompareDateRange]);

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
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "col-span-2 sm:col-span-1 w-full sm:w-auto justify-start gap-2",
                    isComparing && "border-indigo-500/50 ring-1 ring-indigo-500/20 bg-indigo-500/5",
                  )}
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-foreground/80" />
                  {triggerDateDisplay}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[calc(100vw-1.5rem)] sm:w-auto sm:max-w-none max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden p-0 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xl"
                align="end"
              >
                <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/80 dark:divide-zinc-800/80">
                  {/* Left sidebar: Search Input + Presets List + Compare Toggle */}
                  <div className="w-full sm:w-[195px] flex flex-col justify-between shrink-0 bg-zinc-50/70 dark:bg-[#18181b]">
                    <div>
                      {/* Search Input Bar */}
                      <div className="p-2.5 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                        <SearchInput
                          size="xs"
                          placeholder="Buscar período..."
                          value={presetSearchTerm}
                          onChange={(e) => setPresetSearchTerm(e.target.value)}
                          onClear={() => setPresetSearchTerm("")}
                        />
                      </div>

                      {/* Presets List */}
                      <div className="p-2 flex flex-col gap-0.5 max-h-[250px] overflow-y-auto">
                        {filteredPresets.map((preset) => {
                          const isSelected = dateFilter === preset.key;
                          return (
                            <BareButton
                              key={preset.key}
                              type="button"
                              onClick={() => handleSelectPreset(preset)}
                              className={cn(
                                "w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-all cursor-pointer select-none text-left",
                                isSelected
                                  ? "bg-primary/10 text-primary font-semibold"
                                  : "text-foreground/80 hover:bg-muted/50 hover:text-foreground font-normal",
                              )}
                            >
                              <span>{preset.label}</span>
                              {isSelected && (
                                <Check className="w-4 h-4 text-primary stroke-[2.5]" />
                              )}
                            </BareButton>
                          );
                        })}
                        {filteredPresets.length === 0 && (
                          <div className="p-4 text-center text-xs text-muted-foreground">
                            Nenhum período encontrado
                          </div>
                        )}
                      </div>

                      {/* Atalhos rápidos de semanas (Seg–Dom) */}
                      <div className="px-2.5 pb-2 pt-1.5 border-t border-border/60">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground mb-1.5">
                          Semanas (Seg–Dom)
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {[0, 1, 2, 3].map((weeksAgo) => {
                            const targetMonday = subDays(
                              startOfWeek(new Date(), { weekStartsOn: 1 }),
                              weeksAgo * 7,
                            );
                            targetMonday.setHours(0, 0, 0, 0);
                            const targetSunday = addDays(targetMonday, 6);
                            targetSunday.setHours(23, 59, 59, 999);
                            const key = weeksAgo === 0 ? "semana" : weeksAgo === 1 ? "semana_passada" : `week_minus_${weeksAgo}`;
                            const isActive = dateFilter === key;
                            const label = weeksAgo === 0 ? "Atual" : weeksAgo === 1 ? "Pass." : `-${weeksAgo}s`;
                            return (
                              <BareButton
                                key={key}
                                type="button"
                                onClick={() =>
                                  handleSelectPreset(
                                    weeksAgo <= 1
                                      ? { label, key }
                                      : { label, key, from: targetMonday, to: targetSunday },
                                  )
                                }
                                title={`${format(targetMonday, "dd/MM")} - ${format(targetSunday, "dd/MM")}`}
                                className={cn(
                                  "px-1.5 py-1 text-[11px] font-medium rounded-md border text-center transition-colors cursor-pointer",
                                  isActive
                                    ? "bg-primary/10 border-primary/40 text-primary font-semibold"
                                    : "bg-card border-border/70 text-muted-foreground hover:text-foreground hover:border-border",
                                )}
                              >
                                {label}
                              </BareButton>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Comparative Mode Toggle */}
                    <div className="p-2.5 pt-2 border-t border-border/80 bg-muted/20 flex flex-col gap-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-foreground">
                          Comparar
                        </span>
                        <Switch
                          checked={isComparing}
                          onCheckedChange={(checked) => setIsComparing(checked)}
                        />
                      </div>

                      {isComparing && (
                        <div className="flex flex-col gap-1 bg-card/60 p-1 rounded-md border border-border/80">
                          <BareButton
                            type="button"
                            onClick={() =>
                              setComparisonType("previous_period")
                            }
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "previous_period"
                                ? "bg-primary text-primary-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Período anterior
                          </BareButton>
                          <BareButton
                            type="button"
                            onClick={() =>
                              setComparisonType("same_period_last_year")
                            }
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "same_period_last_year"
                                ? "bg-primary text-primary-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Ano anterior (YoY)
                          </BareButton>
                          <BareButton
                            type="button"
                            onClick={() => {
                              setComparisonType("custom");
                              setActiveCalendarTab("compare");
                            }}
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "custom"
                                ? "bg-primary text-primary-foreground font-semibold"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Personalizado
                          </BareButton>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Calendar */}
                  <div className="p-3 bg-card flex flex-col justify-between">
                    {isComparing && comparisonType === "custom" && (
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                        <BareButton
                          type="button"
                          onClick={() => setActiveCalendarTab("primary")}
                          className={cn(
                            "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                            activeCalendarTab === "primary"
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-muted/40 text-muted-foreground border-border hover:text-foreground",
                          )}
                        >
                          Período Principal
                        </BareButton>
                        <BareButton
                          type="button"
                          onClick={() => setActiveCalendarTab("compare")}
                          className={cn(
                            "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                            activeCalendarTab === "compare"
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-muted/40 text-muted-foreground border-border hover:text-foreground",
                          )}
                        >
                          Período Comparado
                        </BareButton>
                      </div>
                    )}

                    <Calendar
                      mode="range"
                      numberOfMonths={isMobileViewport ? 1 : 2}
                      selected={
                        isComparing &&
                        comparisonType === "custom" &&
                        activeCalendarTab === "compare"
                          ? customCompareRange || {
                              from: prevStartDate,
                              to: prevEndDate,
                            }
                          : customRange || { from: startDate, to: endDate }
                      }
                      onSelect={(range) => {
                        if (
                          isComparing &&
                          comparisonType === "custom" &&
                          activeCalendarTab === "compare"
                        ) {
                          if (range?.from && range?.to) {
                            const fromDate = new Date(range.from);
                            fromDate.setHours(0, 0, 0, 0);
                            const toDate = new Date(range.to);
                            toDate.setHours(23, 59, 59, 999);
                            setCustomCompareRange({
                              from: fromDate,
                              to: toDate,
                            });
                          } else if (range?.from) {
                            const fromDate = new Date(range.from);
                            fromDate.setHours(0, 0, 0, 0);
                            setCustomCompareRange({
                              from: fromDate,
                              to: undefined,
                            });
                          } else {
                            setCustomCompareRange(undefined);
                          }
                          return;
                        }

                        if (range?.from && range?.to) {
                          const fromDate = new Date(range.from);
                          fromDate.setHours(0, 0, 0, 0);
                          const toDate = new Date(range.to);
                          toDate.setHours(23, 59, 59, 999);
                          setCustomRange({ from: fromDate, to: toDate });
                          setDateFilter("data");
                        } else if (range?.from) {
                          const fromDate = new Date(range.from);
                          fromDate.setHours(0, 0, 0, 0);
                          setCustomRange({ from: fromDate, to: undefined });
                          setDateFilter("data");
                        } else {
                          setCustomRange(undefined);
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Bottom Footer Bar */}
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/80 bg-card">
                  <BareButton
                    type="button"
                    onClick={() => {
                      setDateFilter("hoje");
                      setCustomRange(undefined);
                      setCalendarOpen(false);
                    }}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Hoje
                  </BareButton>
                  <div className="flex items-center gap-2">
                    <BareButton
                      type="button"
                      onClick={() => setCalendarOpen(false)}
                      className="px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancelar
                    </BareButton>
                    <Button
                      size="sm"
                      className="h-8 px-4 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg"
                      onClick={() => setCalendarOpen(false)}
                    >
                      Aplicar
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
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
