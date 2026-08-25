"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowDown,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  CircleDollarSign,
  Eye,
  Filter,
  MoreHorizontal,
  MousePointerClick,
  PackageCheck,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingDown,
} from "lucide-react";
import {
  useAdsMonthlyGrid,
  useAdsRangeGrid,
  useAdsWeeklyGrid,
  type AdSpendWeeklyGrid,
} from "@/hooks/use-ads";
import {
  formatCurrency,
  formatDate,
  formatMarketplaceLabel,
  formatPct,
  getMonday,
} from "@/components/modules/sales/ads-utils";
import { MarketplaceCalendar } from "@/components/modules/marketing/MarketplaceCalendar";
import { GuilherminaExecutiveInsights } from "@/components/modules/marketing/GuilherminaExecutiveInsights";
import { AiDecisionSuggestionsModal } from "@/components/modules/marketing/AiDecisionSuggestionsModal";
import { AdsWeeklyPlanner } from "@/components/modules/sales/AdsWeeklyPlanner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Switch } from "@/components/ui/switch";
import { DateRange as DayPickerDateRange } from "react-day-picker";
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
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

export type DateRange = { start: string; end: string };

export interface DatePresetItem {
  label: string;
  key: string;
  from?: Date;
  to?: Date;
}

const BASE_DATE_PRESETS: DatePresetItem[] = [
  { label: "Hoje", key: "hoje" },
  { label: "Ontem", key: "ontem" },
  { label: "Semana atual", key: "semana" },
  { label: "Mês atual", key: "mes" },
  { label: "Ano atual", key: "ano" },
];

const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  quinze: 15,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  noventa: 90,
  cem: 100,
  cento: 100,
};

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
  const [dateFilter, setDateFilter] = useState<string>("mes");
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
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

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
      const start = startOfWeek(new Date(), { weekStartsOn: 0 });
      start.setHours(0, 0, 0, 0);
      const end = new Date(todayDate);
      end.setHours(23, 59, 59, 999);
      return { startDate: start, endDate: end };
    }
    if (dateFilter === "semana_passada") {
      const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 0 });
      const start = subDays(currentWeekStart, 7);
      start.setHours(0, 0, 0, 0);
      const end = subDays(currentWeekStart, 1);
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
      const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 0 });
      const prevWeekStart = subDays(currentWeekStart, 7);
      const start = new Date(prevWeekStart);
      start.setHours(0, 0, 0, 0);
      const end = subDays(todayDate, 7);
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

  const performanceQueries = useAdsRangeGrid(
    performanceRange.start,
    performanceRange.end,
  );
  const performanceGrid = useMemo(
    () => performanceQueries.flatMap((query) => query.data ?? []),
    [performanceQueries],
  );
  const isPerformanceLoading = performanceQueries.some(
    (query) => query.isLoading,
  );

  const monthlyQueries = useAdsMonthlyGrid(startDate);
  const marketingGrid = useMemo(
    () => monthlyQueries.flatMap((query) => query.data ?? []),
    [monthlyQueries],
  );
  const isMarketingLoading = monthlyQueries.some((query) => query.isLoading);

  const kpis = useMemo(() => {
    const totals = { spend: 0, orders: 0, adsRevenue: 0, totalRevenue: 0 };
    const startStr = format(startDate, "yyyy-MM-dd");
    const endStr = format(endDate, "yyyy-MM-dd");

    const sourceGrid = performanceGrid.length > 0 ? performanceGrid : marketingGrid;

    sourceGrid.forEach((row) => {
      row.days
        .filter((day) => day.date >= startStr && day.date <= endStr)
        .forEach((day) => {
          const spent = day.spent || 0;
          totals.spend += spent;
          totals.orders += day.orders_with_ads || 0;

          if (day.acos && day.acos > 0) {
            totals.adsRevenue += spent / (day.acos / 100);
          }
          if (day.tacos && day.tacos > 0) {
            totals.totalRevenue += spent / (day.tacos / 100);
          }
        });
    });

    return {
      ...totals,
      acos:
        totals.adsRevenue > 0 ? (totals.spend / totals.adsRevenue) * 100 : 0,
      tacos:
        totals.totalRevenue > 0
          ? (totals.spend / totals.totalRevenue) * 100
          : 0,
    };
  }, [performanceGrid, marketingGrid, startDate, endDate]);
  const valueOrLoading = (value: string) => (isMarketingLoading || isPerformanceLoading ? "—" : value);

  return (
    <div className="w-full min-h-screen bg-white text-foreground pb-12">
      {/* Top Action Bar */}
      <div className="sticky top-0 z-30 bg-white border-b border-border py-3 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-foreground font-display">
                Marketing & Ads
              </h1>
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Tempo Real
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gestão de investimento, campanhas, funil e performance de Ads
            </p>
          </div>

          {/* Top Right Date Filter Popover identical to Vendas */}
          <div className="flex items-center gap-2.5">
            <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "h-8 gap-2 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer",
                    isComparing && "border-primary/50 ring-1 ring-primary/20 bg-primary/[0.03]",
                  )}
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-foreground/80" />
                  {triggerDateDisplay}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-auto p-0 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
                align="end"
              >
                <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-border/80">
                  {/* Left sidebar: Search Input + Presets List + Compare Toggle */}
                  <div className="w-full sm:w-[195px] flex flex-col justify-between shrink-0 bg-muted/10">
                    <div>
                      {/* Search Input Bar */}
                      <div className="p-2.5 pb-2 border-b border-border/80 bg-muted/20">
                        <div className="relative">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/70" />
                          <input
                            type="text"
                            placeholder="Buscar período..."
                            value={presetSearchTerm}
                            onChange={(e) =>
                              setPresetSearchTerm(e.target.value)
                            }
                            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-background border border-border rounded-lg outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/70"
                          />
                        </div>
                      </div>

                      {/* Presets List */}
                      <div className="p-2 flex flex-col gap-0.5 max-h-[250px] overflow-y-auto">
                        {filteredPresets.map((preset) => {
                          const isSelected = dateFilter === preset.key;
                          return (
                            <button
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
                            </button>
                          );
                        })}
                        {filteredPresets.length === 0 && (
                          <div className="p-4 text-center text-xs text-muted-foreground">
                            Nenhum período encontrado
                          </div>
                        )}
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
                          <button
                            type="button"
                            onClick={() =>
                              setComparisonType("previous_period")
                            }
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "previous_period"
                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Período anterior
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setComparisonType("same_period_last_year")
                            }
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "same_period_last_year"
                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Ano anterior (YoY)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setComparisonType("custom");
                              setActiveCalendarTab("compare");
                            }}
                            className={cn(
                              "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                              comparisonType === "custom"
                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            Personalizado
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Calendar */}
                  <div className="p-3 bg-card flex flex-col justify-between">
                    {isComparing && comparisonType === "custom" && (
                      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                        <button
                          type="button"
                          onClick={() => setActiveCalendarTab("primary")}
                          className={cn(
                            "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                            activeCalendarTab === "primary"
                              ? "bg-primary text-primary-foreground border-primary shadow-xs"
                              : "bg-muted/40 text-muted-foreground border-border hover:text-foreground",
                          )}
                        >
                          Período Principal
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveCalendarTab("compare")}
                          className={cn(
                            "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                            activeCalendarTab === "compare"
                              ? "bg-primary text-primary-foreground border-primary shadow-xs"
                              : "bg-muted/40 text-muted-foreground border-border hover:text-foreground",
                          )}
                        >
                          Período Comparado
                        </button>
                      </div>
                    )}

                    <Calendar
                      mode="range"
                      numberOfMonths={2}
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
                        } else {
                          setCustomRange(undefined);
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Bottom Footer Bar */}
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/80 bg-card">
                  <button
                    type="button"
                    onClick={() => {
                      setDateFilter("hoje");
                      setCustomRange(undefined);
                      setCalendarOpen(false);
                    }}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Hoje
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(false)}
                      className="px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded-lg transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <Button
                      size="sm"
                      className="h-8 px-4 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg shadow-sm"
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
      </div>

      <div className="flex flex-col gap-6 w-full">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Investimento em Ads */}
          <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-muted-foreground">Investimento em Ads</span>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                {valueOrLoading(formatCurrency(kpis.spend))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                Fat. Ads: {valueOrLoading(formatCurrency(kpis.adsRevenue))}
              </p>
            </div>
          </div>

          {/* Card 2: Pedidos com Ads */}
          <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-muted-foreground">Pedidos com Ads</span>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                {valueOrLoading(kpis.orders.toLocaleString("pt-BR"))} <span className="text-sm font-normal text-muted-foreground">ped.</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                Ticket Médio Ads: {valueOrLoading(formatCurrency(kpis.orders > 0 ? kpis.adsRevenue / kpis.orders : 0))}
              </p>
            </div>
          </div>

          {/* Card 3: ACOS Médio */}
          <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-muted-foreground">ACOS Médio</span>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                {valueOrLoading(`${kpis.acos.toFixed(1).replace(".", ",")}%`)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                Custo/Ped: {valueOrLoading(formatCurrency(kpis.orders > 0 ? kpis.spend / kpis.orders : 0))}
              </p>
            </div>
          </div>

          {/* Card 4: TACOS Médio */}
          <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-muted-foreground">TACOS Médio</span>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                {valueOrLoading(`${kpis.tacos.toFixed(1).replace(".", ",")}%`)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                Faturamento Total: {valueOrLoading(formatCurrency(kpis.totalRevenue))}
              </p>
            </div>
          </div>
        </div>

        {/* AI Executive Insights Banner */}
        <GuilherminaExecutiveInsights
          kpis={kpis}
          grid={performanceGrid.length > 0 ? performanceGrid : marketingGrid}
          periodLabel={triggerDateDisplay}
          onOpenAiModal={() => setIsAiModalOpen(true)}
        />

        {/* Middle Row: Performance de Campanhas & Funil de Conversão */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="h-full min-w-0">
            <CampaignPerformanceCard
              grid={performanceGrid}
              range={performanceRange}
              isLoading={isPerformanceLoading}
            />
          </div>

          <div className="h-full min-h-[320px]">
            <MarketingFunnelCard
              grid={performanceGrid.length > 0 ? performanceGrid : marketingGrid}
              range={performanceRange}
              isLoading={isPerformanceLoading}
            />
          </div>
        </div>

        {/* Bottom Row: Planejamento / Tabela de Campanhas & Calendário de Eventos */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <CampaignTable />
          </div>
          <div className="relative h-full min-h-[440px]">
            <div className="absolute inset-0">
              <MarketplaceCalendar className="h-full" />
            </div>
          </div>
        </div>
      </div>

      {/* AI Decision Suggestions Modal */}
      <AiDecisionSuggestionsModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        grid={performanceGrid.length > 0 ? performanceGrid : marketingGrid}
      />
    </div>
  );
}

// ── Comparative Performance Chart Card ────────────────────

export type AdsMetricKey =
  | "spent"
  | "revenue"
  | "orders_with_ads"
  | "total_orders"
  | "impressions"
  | "clicks"
  | "acos"
  | "roas"
  | "ctr"
  | "cvr"
  | "cpc"
  | "cpa";

interface MetricDefinition {
  key: AdsMetricKey;
  label: string;
  shortLabel: string;
  group: "volume" | "efficiency";
  format: (value: number) => string;
  calculate: (d: DayAccumulator) => number;
}

interface DayAccumulator {
  date: string;
  spent: number;
  revenue: number;
  orders_with_ads: number;
  total_orders: number;
  impressions: number;
  clicks: number;
  items_sold: number;
  add_to_cart: number;
}

const ADS_METRICS_LIST: MetricDefinition[] = [
  {
    key: "spent",
    label: "Investimento",
    shortLabel: "Invest.",
    group: "volume",
    format: (v) => formatCurrency(v),
    calculate: (d) => d.spent,
  },
  {
    key: "revenue",
    label: "Receita Ads",
    shortLabel: "Receita",
    group: "volume",
    format: (v) => formatCurrency(v),
    calculate: (d) => d.revenue,
  },
  {
    key: "orders_with_ads",
    label: "Pedidos por Ads",
    shortLabel: "Ped. Ads",
    group: "volume",
    format: (v) => `${Number(v).toLocaleString("pt-BR")} ped.`,
    calculate: (d) => d.orders_with_ads,
  },
  {
    key: "total_orders",
    label: "Total de Pedidos",
    shortLabel: "Total Ped.",
    group: "volume",
    format: (v) => `${Number(v).toLocaleString("pt-BR")} ped.`,
    calculate: (d) => d.total_orders,
  },
  {
    key: "impressions",
    label: "Impressões",
    shortLabel: "Impr.",
    group: "volume",
    format: (v) => `${Number(v).toLocaleString("pt-BR")} imp.`,
    calculate: (d) => d.impressions,
  },
  {
    key: "clicks",
    label: "Cliques",
    shortLabel: "Cliques",
    group: "volume",
    format: (v) => `${Number(v).toLocaleString("pt-BR")} cliq.`,
    calculate: (d) => d.clicks,
  },
  {
    key: "acos",
    label: "ACOS",
    shortLabel: "ACOS",
    group: "efficiency",
    format: (v) => `${v.toFixed(1).replace(".", ",")}%`,
    calculate: (d) => (d.revenue > 0 ? (d.spent / d.revenue) * 100 : 0),
  },
  {
    key: "roas",
    label: "ROAS",
    shortLabel: "ROAS",
    group: "efficiency",
    format: (v) => `${v.toFixed(2).replace(".", ",")}x`,
    calculate: (d) => (d.spent > 0 ? d.revenue / d.spent : 0),
  },
  {
    key: "ctr",
    label: "CTR",
    shortLabel: "CTR",
    group: "efficiency",
    format: (v) => `${v.toFixed(2).replace(".", ",")}%`,
    calculate: (d) => (d.impressions > 0 ? (d.clicks / d.impressions) * 100 : 0),
  },
  {
    key: "cvr",
    label: "Taxa de Conversão (CVR)",
    shortLabel: "CVR",
    group: "efficiency",
    format: (v) => `${v.toFixed(2).replace(".", ",")}%`,
    calculate: (d) => (d.clicks > 0 ? (d.orders_with_ads / d.clicks) * 100 : 0),
  },
  {
    key: "cpc",
    label: "CPC Médio",
    shortLabel: "CPC",
    group: "efficiency",
    format: (v) => formatCurrency(v),
    calculate: (d) => (d.clicks > 0 ? d.spent / d.clicks : 0),
  },
  {
    key: "cpa",
    label: "CPA Médio",
    shortLabel: "CPA",
    group: "efficiency",
    format: (v) => formatCurrency(v),
    calculate: (d) => (d.orders_with_ads > 0 ? d.spent / d.orders_with_ads : 0),
  },
];

const METRICS_MAP = new Map<AdsMetricKey, MetricDefinition>(
  ADS_METRICS_LIST.map((m) => [m.key, m])
);

function CampaignPerformanceCard({
  grid,
  range,
  isLoading,
}: {
  grid: ReturnType<typeof useAdsWeeklyGrid>["data"];
  range: DateRange;
  isLoading: boolean;
}) {
  const [primaryMetric, setPrimaryMetric] = useState<AdsMetricKey>("spent");
  const [secondaryMetric, setSecondaryMetric] = useState<AdsMetricKey>("orders_with_ads");

  const primaryConfig = METRICS_MAP.get(primaryMetric) ?? ADS_METRICS_LIST[0];
  const secondaryConfig = METRICS_MAP.get(secondaryMetric) ?? ADS_METRICS_LIST[2];

  const safeGrid = grid ?? [];
  const chartData = useMemo(() => {
    const byDay = new Map<string, DayAccumulator>();

    safeGrid.forEach((row) => {
      row.days
        .filter((day) => day.date >= range.start && day.date <= range.end)
        .forEach((day) => {
          const current = byDay.get(day.date) ?? {
            date: day.date,
            spent: 0,
            revenue: 0,
            orders_with_ads: 0,
            total_orders: 0,
            impressions: 0,
            clicks: 0,
            items_sold: 0,
            add_to_cart: 0,
          };
          current.spent += day.spent || 0;
          current.revenue += day.revenue || 0;
          current.orders_with_ads += day.orders_with_ads || 0;
          current.total_orders += day.total_orders || 0;
          current.impressions += day.impressions || 0;
          current.clicks += day.clicks || 0;
          current.items_sold += day.items_sold || 0;
          current.add_to_cart += day.add_to_cart || 0;
          byDay.set(day.date, current);
        });
    });

    return Array.from(byDay.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => {
        const primaryVal = primaryConfig.calculate(day);
        const secondaryVal = secondaryConfig.calculate(day);
        return {
          ...day,
          primaryVal,
          secondaryVal,
          label: new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit",
            month: "short",
          }).format(new Date(`${day.date}T12:00:00`)),
        };
      });
  }, [range, safeGrid, primaryConfig, secondaryConfig]);

  const isDenseSeries = chartData.length > 31;
  const barSize = chartData.length > 90 ? 3 : chartData.length > 31 ? 6 : 22;
  const xAxisInterval = Math.max(0, Math.ceil(chartData.length / 9) - 1);

  return (
    <div className="border border-border rounded-lg bg-white overflow-hidden shadow-2xs h-full flex flex-col">
      {/* Header Bar */}
      <div className="px-6 py-4 border-b border-border bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-3 shrink-0">
        <div>
          <h3 className="text-sm font-semibold text-foreground tracking-tight">
            Performance de Campanhas
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Comparativo de {primaryConfig.label.toLowerCase()} (barras) e {secondaryConfig.label.toLowerCase()} (linha)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Primary Metric Dropdown (Bar) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-3 text-xs font-medium text-foreground bg-card border border-border hover:bg-muted/40 shadow-2xs rounded-lg cursor-pointer"
              >
                <div className="w-2.5 h-2.5 rounded-xs bg-[#18181b] shrink-0" />
                <span>{primaryConfig.label}</span>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5 bg-card border border-border rounded-lg shadow-xl">
              <div className="px-2 py-1.5 text-xs font-semibold text-foreground">
                Métrica das Barras
              </div>
              <DropdownMenuSeparator className="my-1" />
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Volume & Faturamento
              </div>
              {ADS_METRICS_LIST.filter((m) => m.group === "volume").map((m) => (
                <DropdownMenuCheckboxItem
                  key={m.key}
                  checked={primaryMetric === m.key}
                  onCheckedChange={() => setPrimaryMetric(m.key)}
                  className="text-xs font-medium cursor-pointer"
                >
                  {m.label}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator className="my-1" />
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Eficiência & Ratios
              </div>
              {ADS_METRICS_LIST.filter((m) => m.group === "efficiency").map((m) => (
                <DropdownMenuCheckboxItem
                  key={m.key}
                  checked={primaryMetric === m.key}
                  onCheckedChange={() => setPrimaryMetric(m.key)}
                  className="text-xs font-medium cursor-pointer"
                >
                  {m.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <span className="text-xs font-medium text-muted-foreground">vs</span>

          {/* Secondary Metric Dropdown (Line) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-3 text-xs font-medium text-foreground bg-card border border-border hover:bg-muted/40 shadow-2xs rounded-lg cursor-pointer"
              >
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">{secondaryConfig.label}</span>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5 bg-card border border-border rounded-lg shadow-xl">
              <div className="px-2 py-1.5 text-xs font-semibold text-foreground">
                Métrica da Linha
              </div>
              <DropdownMenuSeparator className="my-1" />
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Volume & Faturamento
              </div>
              {ADS_METRICS_LIST.filter((m) => m.group === "volume").map((m) => (
                <DropdownMenuCheckboxItem
                  key={m.key}
                  checked={secondaryMetric === m.key}
                  onCheckedChange={() => setSecondaryMetric(m.key)}
                  className="text-xs font-medium cursor-pointer"
                >
                  {m.label}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator className="my-1" />
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Eficiência & Ratios
              </div>
              {ADS_METRICS_LIST.filter((m) => m.group === "efficiency").map((m) => (
                <DropdownMenuCheckboxItem
                  key={m.key}
                  checked={secondaryMetric === m.key}
                  onCheckedChange={() => setSecondaryMetric(m.key)}
                  className="text-xs font-medium cursor-pointer"
                >
                  {m.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Chart Content */}
      <div className="px-6 pt-4 pb-2 flex-1 flex flex-col justify-end">
        <div className="h-72 w-full">
          {isLoading ? (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Carregando desempenho...
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sem dados de desempenho para o período.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 12, right: 8, left: 4, bottom: 4 }}
              >
                <CartesianGrid stroke="#e4e4e7" strokeDasharray="3 3" vertical={false} opacity={0.6} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  interval={xAxisInterval}
                  minTickGap={16}
                  tickMargin={8}
                  tick={{ fill: "#71717a", fontSize: 11 }}
                />
                <YAxis yAxisId="primary" hide domain={['auto', 'auto']} />
                <YAxis yAxisId="secondary" orientation="right" hide domain={['auto', 'auto']} />
                <Tooltip
                  isAnimationActive={false}
                  cursor={{ fill: "rgba(0,0,0,0.03)" }}
                  contentStyle={{
                    backgroundColor: "var(--card, #ffffff)",
                    border: "1px solid var(--border, #e4e4e7)",
                    borderRadius: 8,
                    fontSize: 12,
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    color: "var(--foreground, #18181b)",
                  }}
                  formatter={(value: any, name: any) => {
                    const num = Number(value) || 0;
                    if (name === primaryConfig.label) {
                      return [primaryConfig.format(num), name];
                    }
                    if (name === secondaryConfig.label) {
                      return [secondaryConfig.format(num), name];
                    }
                    return [num.toString(), name];
                  }}
                />
                <Bar
                  yAxisId="primary"
                  dataKey="primaryVal"
                  name={primaryConfig.label}
                  fill="#18181b"
                  radius={[4, 4, 0, 0]}
                  barSize={barSize}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="secondary"
                  type="monotone"
                  dataKey="secondaryVal"
                  name={secondaryConfig.label}
                  stroke="#10b981"
                  strokeWidth={2}
                  isAnimationActive={false}
                  dot={
                    isDenseSeries
                      ? false
                      : { r: 3, fill: "#10b981", strokeWidth: 0 }
                  }
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

function MarketingFunnelCard({
  grid,
  range,
  isLoading,
}: {
  grid: ReturnType<typeof useAdsWeeklyGrid>["data"];
  range: DateRange;
  isLoading: boolean;
}) {
  const safeGrid = grid ?? [];

  const funnelData = useMemo(() => {
    let impressions = 0;
    let clicks = 0;
    let carts = 0;
    let orders = 0;
    let items = 0;

    safeGrid.forEach((row) => {
      row.days
        .filter((d) => d.date >= range.start && d.date <= range.end)
        .forEach((d) => {
          impressions += d.impressions || 0;
          clicks += d.clicks || 0;
          carts += d.add_to_cart || 0;
          orders += d.orders_with_ads || 0;
          items += d.items_sold || 0;
        });
    });

    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    const cartRate = clicks > 0 ? (carts / clicks) * 100 : 0;
    const checkoutRate = carts > 0 ? (orders / carts) * 100 : 0;
    const cvr = clicks > 0 ? (orders / clicks) * 100 : 0;
    const itemsPerOrder = orders > 0 ? items / orders : 1;

    const stages = [
      {
        id: 0,
        name: "Impressões",
        icon: Eye,
        rate: "100%",
        rateLabel: "Alcance total",
        raw: impressions,
        formatted: Number(impressions).toLocaleString("pt-BR"),
        widthPct: 100,
        color: "from-blue-500 to-blue-600",
        barColor: "bg-blue-600",
        badgeBg: "bg-blue-50 text-blue-700 border-blue-200",
        dropOff: null,
        description: "Visualizações totais geradas pelos anúncios",
      },
      {
        id: 1,
        name: "Cliques",
        icon: MousePointerClick,
        rate: `${ctr.toFixed(1).replace(".", ",")}%`,
        rateLabel: "CTR",
        raw: clicks,
        formatted: Number(clicks).toLocaleString("pt-BR"),
        widthPct: Math.max(18, Math.min(84, 20 + Math.log10(clicks + 1) * 16)),
        color: "from-teal-500 to-teal-600",
        barColor: "bg-teal-600",
        badgeBg: "bg-teal-50 text-teal-700 border-teal-200",
        dropOff: impressions > 0 ? `${(100 - ctr).toFixed(1).replace(".", ",")}% abandono` : null,
        description: "Acessos diretos à página do produto",
      },
      {
        id: 2,
        name: "Carrinhos",
        icon: ShoppingCart,
        rate: `${cartRate.toFixed(1).replace(".", ",")}%`,
        rateLabel: "Cart Rate",
        raw: carts,
        formatted: Number(carts).toLocaleString("pt-BR"),
        widthPct: Math.max(14, Math.min(68, 16 + Math.log10(carts + 1) * 14)),
        color: "from-amber-500 to-orange-500",
        barColor: "bg-orange-500",
        badgeBg: "bg-orange-50 text-orange-700 border-orange-200",
        dropOff: clicks > 0 ? `${(100 - cartRate).toFixed(1).replace(".", ",")}% abandono` : null,
        description: "Itens adicionados com intenção de compra",
      },
      {
        id: 3,
        name: "Pedidos Ads",
        icon: ShoppingBag,
        rate: `${cvr.toFixed(1).replace(".", ",")}%`,
        rateLabel: "CVR",
        raw: orders,
        formatted: Number(orders).toLocaleString("pt-BR"),
        widthPct: Math.max(10, Math.min(52, 12 + Math.log10(orders + 1) * 12)),
        color: "from-purple-600 to-violet-600",
        barColor: "bg-purple-600",
        badgeBg: "bg-purple-50 text-purple-700 border-purple-200",
        dropOff: carts > 0 ? `${(100 - checkoutRate).toFixed(1).replace(".", ",")}% abandono` : null,
        description: "Pedidos finalizados e atribuídos aos anúncios",
      },
      {
        id: 4,
        name: "Itens Vendidos",
        icon: PackageCheck,
        rate: `${itemsPerOrder.toFixed(1).replace(".", ",")} un/ped`,
        rateLabel: "Média/pedido",
        raw: items,
        formatted: Number(items).toLocaleString("pt-BR"),
        widthPct: Math.max(8, Math.min(42, 10 + Math.log10(items + 1) * 10)),
        color: "from-pink-500 to-rose-600",
        barColor: "bg-pink-600",
        badgeBg: "bg-pink-50 text-pink-700 border-pink-200",
        dropOff: null,
        description: `Média de ${itemsPerOrder.toFixed(2).replace(".", ",")} unidades por pedido faturado`,
      },
    ];

    return {
      impressions,
      clicks,
      carts,
      orders,
      items,
      ctr,
      cartRate,
      checkoutRate,
      cvr,
      stages,
      hasData: impressions > 0 || clicks > 0 || orders > 0,
    };
  }, [safeGrid, range]);

  return (
    <div className="border border-border rounded-lg bg-white overflow-hidden shadow-2xs h-full flex flex-col">
      {/* Header Bar */}
      <div className="px-4 py-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h3 className="text-xs font-semibold text-foreground tracking-tight">
            Funil de Conversão
          </h3>
          <p className="text-[11px] text-muted-foreground">
            Eficiência e jornada de Ads
          </p>
        </div>
        <span className="text-[11px] font-mono text-muted-foreground font-semibold">
          CVR {funnelData.cvr.toFixed(1).replace(".", ",")}%
        </span>
      </div>

      {/* Funnel Content */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Carregando funil...
          </div>
        ) : !funnelData.hasData ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Sem dados de conversão para o período.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Top Score Headline */}
            <div className="flex items-baseline justify-between border-b border-border/50 pb-2.5">
              <div>
                <span className="text-xl font-bold tracking-tight text-foreground">
                  {funnelData.orders.toLocaleString("pt-BR")}
                </span>
                <span className="text-xs font-medium text-muted-foreground ml-1.5">
                  pedidos Ads
                </span>
              </div>
              <span className="text-[11px] text-muted-foreground font-medium">
                {funnelData.impressions.toLocaleString("pt-BR")} imp. ➔ {funnelData.clicks.toLocaleString("pt-BR")} cliq.
              </span>
            </div>

            {/* Dynamic Interactive Stages */}
            <div className="flex flex-col gap-1.5">
              {funnelData.stages.map((stage, idx) => {
                const Icon = stage.icon;

                return (
                  <div key={stage.id} className="flex flex-col">
                    <div
                      className="group p-2.5 rounded-lg border border-border/70 bg-muted/15 hover:bg-card hover:border-primary/40 hover:shadow-xs transition-all duration-300 ease-[cubic-bezier(0.25,1,0.5,1)] relative overflow-hidden flex flex-col cursor-pointer"
                    >
                      {/* Background Dynamic Progress Bar */}
                      <div
                        className={cn(
                          "absolute left-0 top-0 bottom-0 opacity-15 pointer-events-none transition-all duration-700 ease-out",
                          stage.barColor
                        )}
                        style={{ width: `${stage.widthPct}%` }}
                      />

                      {/* Main Row: Icon + Name + Count + Rate Pill */}
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        {/* Left: Icon + Name */}
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={cn(
                              "w-5 h-5 rounded flex items-center justify-center shrink-0 border transition-transform duration-300 group-hover:scale-105",
                              stage.badgeBg
                            )}
                          >
                            <Icon className="w-3 h-3" />
                          </div>
                          <span className="text-xs font-semibold text-foreground truncate">
                            {stage.name}
                          </span>
                        </div>

                        {/* Right: Count + Metric Pill */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold text-foreground tabular-nums">
                            {stage.formatted}
                          </span>
                          <span
                            className={cn(
                              "text-[10px] font-bold px-1.5 py-0.5 rounded border tracking-tight tabular-nums transition-colors duration-200",
                              stage.badgeBg
                            )}
                          >
                            {stage.rate}
                          </span>
                        </div>
                      </div>

                      {/* Smooth Expand/Collapse Details (Pure CSS Grid) */}
                      <div className="relative z-10 grid grid-rows-[0fr] group-hover:grid-rows-[1fr] transition-all duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]">
                        <div className="overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-250 delay-75">
                          <div className="pt-2 mt-1.5 border-t border-border/50 text-[11px] text-muted-foreground flex items-center justify-between">
                            <span className="truncate pr-2">{stage.description}</span>
                            {stage.dropOff && (
                              <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-0.5 shrink-0 tabular-nums">
                                <TrendingDown className="w-3 h-3" />
                                {stage.dropOff}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Drop-off connector line between steps */}
                    {idx < funnelData.stages.length - 1 && (
                      <div className="flex items-center justify-center py-0.5">
                        <div className="w-px h-1 bg-border/80" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Metrics Breakdown Grid */}
            <div className="grid grid-cols-2 gap-4 pt-2.5 border-t border-border/60">
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Taxa de Cliques (CTR)
                </span>
                <span className="text-xs font-bold text-foreground mt-0.5 tabular-nums">
                  {funnelData.ctr.toFixed(2).replace(".", ",")}%
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Taxa de Carrinho
                </span>
                <span className="text-xs font-bold text-foreground mt-0.5 tabular-nums">
                  {funnelData.cartRate.toFixed(1).replace(".", ",")}%
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CampaignProductDetails({
  marketplaces,
}: {
  marketplaces: AdSpendWeeklyGrid[];
}) {
  const marketplaceNames = Array.from(
    new Set(
      marketplaces.map((row) =>
        formatMarketplaceLabel(row.marketplace ?? row.channel),
      ),
    ),
  );
  const dailyMetrics = Array.from(
    marketplaces
      .flatMap((row) => row.days)
      .reduce((byDate, day) => {
        const current = byDate.get(day.date) ?? {
          date: day.date,
          spent: 0,
          adsRevenue: 0,
          totalRevenue: 0,
        };
        current.spent += day.spent || 0;
        current.adsRevenue += day.acos ? day.spent / (day.acos / 100) : 0;
        current.totalRevenue += day.tacos ? day.spent / (day.tacos / 100) : 0;
        byDate.set(day.date, current);
        return byDate;
      }, new Map<string, { date: string; spent: number; adsRevenue: number; totalRevenue: number }>())
      .values(),
  )
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => ({
      ...day,
      acos: day.adsRevenue > 0 ? (day.spent / day.adsRevenue) * 100 : null,
      tacos: day.totalRevenue > 0 ? (day.spent / day.totalRevenue) * 100 : null,
      label: new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        day: "2-digit",
      })
        .format(new Date(`${day.date}T12:00:00`))
        .replace(".", "")
        .toUpperCase(),
    }));

  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-3 bg-slate-50/80 p-4">
      <div className="space-y-3">
        <p className="text-sm text-slate-500 text-xs">
          Marketplaces
        </p>
        <div className="space-y-1.5">
          {marketplaceNames.map((marketplace) => (
            <div
              key={marketplace}
              className="rounded-lg bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm"
            >
              {marketplace}
            </div>
          ))}
        </div>
        <button
          type="button"
          className="text-xs font-medium text-indigo-600"
          onClick={() => {
            window.location.href = "/marketing/ads";
          }}
        >
          Gerenciar marketplaces
        </button>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {dailyMetrics.map((day) => (
          <button
            key={day.date}
            type="button"
            className="min-w-0 rounded-xl border border-slate-200 bg-white px-2 py-3 text-left shadow-sm transition-colors hover:border-indigo-200"
            onClick={() => {
              window.location.href = "/marketing/ads";
            }}
          >
            <p className="truncate text-center text-[10px] font-semibold text-slate-500">
              {day.label}
            </p>
            <div className="my-2 border-t border-slate-100" />
            <div className="grid grid-cols-2 gap-1 text-center">
              <div>
                <p className="text-[9px] text-slate-400">ACOS</p>
                <p className="text-[10px] font-semibold text-blue-500">
                  {day.acos === null ? "--" : formatPct(day.acos)}
                </p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400">TACOS</p>
                <p className="text-[10px] font-semibold text-emerald-500">
                  {day.tacos === null ? "--" : formatPct(day.tacos)}
                </p>
              </div>
            </div>
            <p className="mt-2 text-center text-[10px] font-medium text-slate-700">
              Detalhamento
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

function CampaignTable() {
  return <AdsWeeklyPlanner />;
}

function LegacyCampaignTable() {
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [productFilter, setProductFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState("all");
  const currentMonday = getMonday(new Date());
  const weekEnd = new Date(currentMonday);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekRange = `${currentMonday.toLocaleDateString("pt-BR")} - ${weekEnd.toLocaleDateString("pt-BR")}`;
  const { data: grid = [], isLoading } = useAdsWeeklyGrid(
    formatDate(currentMonday),
  );
  const products = Array.from(
    grid
      .reduce((map, row) => {
        const key = row.product_sku.trim();
        const current = map.get(key) ?? {
          name: row.product_name || row.product_sku,
          budget: 0,
          spend: 0,
          ordersWithAds: 0,
          totalOrders: 0,
          adsRevenue: 0,
          totalRevenue: 0,
          marketplaces: [] as AdSpendWeeklyGrid[],
        };
        current.budget += row.weekly_budget || 0;
        current.spend += row.weekly_spent || 0;
        current.ordersWithAds += row.total_orders_with_ads || 0;
        current.totalOrders += row.total_orders || 0;
        current.adsRevenue += row.weekly_acos
          ? row.weekly_spent / (row.weekly_acos / 100)
          : 0;
        current.totalRevenue += row.weekly_tacos
          ? row.weekly_spent / (row.weekly_tacos / 100)
          : 0;
        current.marketplaces.push(row);
        map.set(key, current);
        return map;
      }, new Map<string, { name: string; budget: number; spend: number; ordersWithAds: number; totalOrders: number; adsRevenue: number; totalRevenue: number; marketplaces: AdSpendWeeklyGrid[] }>())
      .values(),
  ).slice(0, 4);
  const filteredProducts = products.filter((product) => {
    const matchesProduct = product.name
      .toLocaleLowerCase("pt-BR")
      .includes(productFilter.trim().toLocaleLowerCase("pt-BR"));
    const matchesDecision =
      decisionFilter === "all" || decisionFilter === "manter";

    return matchesProduct && matchesDecision;
  });

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-5">
        <div className="flex flex-row items-center justify-between">
          <div className="flex flex-col gap-1">
            <p className="text-base font-bold">
              Campanhas em destaque
            </p>
            <p className="text-sm text-slate-500">
              Acompanhe os produtos com maior impacto no período.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-200 py-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800"
            onClick={() => {
              window.location.href = "/marketing/ads";
            }}
          >
            {weekRange}
            <ChevronDown className="h-4 w-4 text-slate-500" />
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center [&>button]:rounded-none [&>button:first-child]:rounded-l-md [&>button:last-child]:rounded-r-md" aria-label="Ações da tabela">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = "/marketing/ads";
                }}
              >
                Decisão
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = "/marketing/ads";
                }}
              >
                Importar Planilha
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  window.location.href = "/marketing/ads";
                }}
              >
                Exportar Planilha
              </Button>
            </div>
            <Button
              size="sm"
              onClick={() => {
                window.location.href = "/marketing/ads";
              }}
              style={{
                backgroundColor: "#18181b",
                borderColor: "#18181b",
                color: "#ffffff",
              }}
            >
              <ChevronDown className="h-4 w-4" /> Novo planejamento
            </Button>
          </div>
        </div>
        {showFilters ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
            <input
              value={productFilter}
              onChange={(event) => setProductFilter(event.target.value)}
              placeholder="Filtrar produto"
              className="h-8 w-48 rounded-md border border-slate-200 bg-white px-2 text-xs outline-none placeholder:text-slate-400 focus:border-indigo-300"
            />
            <select
              value={decisionFilter}
              onChange={(event) => setDecisionFilter(event.target.value)}
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-indigo-300"
            >
              <option value="all">Todas as decisões</option>
              <option value="manter">Manter</option>
            </select>
          </div>
        ) : null}
        <div className="w-full">
          <table className="w-full table-fixed text-left text-xs">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[13%]" />
              <col className="w-[15%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
              <col className="w-[13%]" />
              <col className="w-[13%]" />
            </colgroup>
            <thead className="bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-3 font-medium">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1"
                    onClick={() => setShowFilters((current) => !current)}
                  >
                    Produto
                    <Filter className="h-3 w-3 text-slate-400" />
                  </button>
                </th>
                <th className="whitespace-nowrap px-2 py-3 font-medium">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1"
                    onClick={() => setShowFilters((current) => !current)}
                  >
                    Decisão
                    <Filter className="h-3 w-3 text-slate-400" />
                  </button>
                </th>
                <th className="whitespace-nowrap px-2 py-3 font-medium">
                  Orçamento
                </th>
                <th className="px-2 py-3 font-medium">Ads</th>
                <th className="px-2 py-3 font-medium">Total</th>
                <th className="whitespace-nowrap px-2 py-3 font-medium">
                  ACOS Médio
                </th>
                <th className="whitespace-nowrap px-2 py-3 font-medium">
                  TACOS Médio
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Carregando produtos...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Nenhum produto planejado para esta semana.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const acos =
                    product.adsRevenue > 0
                      ? (product.spend / product.adsRevenue) * 100
                      : null;
                  const tacos =
                    product.totalRevenue > 0
                      ? (product.spend / product.totalRevenue) * 100
                      : null;
                  const isExpanded = expandedProduct === product.name;
                  return (
                    <Fragment key={product.name}>
                      <tr key={product.name} className="hover:bg-slate-50/60">
                        <td className="px-3 py-3 font-medium text-slate-800">
                          <button
                            type="button"
                            className="flex w-full items-center gap-1.5 text-left"
                            title={product.name}
                            onClick={() => {
                              setExpandedProduct((current) =>
                                current === product.name ? null : product.name,
                              );
                            }}
                          >
                            <ChevronDown
                              className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : "-rotate-90"}`}
                            />
                            <span className="truncate">{product.name}</span>
                          </button>
                        </td>
                        <td className="px-2 py-3">
                          <span className="rounded-full bg-purple-100 px-2 py-1 text-[10px] font-semibold text-purple-700">
                            Manter
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-slate-500">
                          {formatCurrency(product.budget)}
                        </td>
                        <td className="px-2 py-3 font-semibold text-slate-900">
                          {product.ordersWithAds}
                        </td>
                        <td className="px-2 py-3 text-slate-700">
                          {product.totalOrders}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3">
                          {acos === null ? (
                            "—"
                          ) : (
                            <span className="font-semibold text-blue-500">
                              {formatPct(acos)}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3">
                          {tacos === null ? (
                            "--"
                          ) : (
                            <span className="font-semibold text-emerald-500">
                              {formatPct(tacos)}
                            </span>
                          )}
                        </td>
                      </tr>
                      {isExpanded ? (
                        <tr key={`${product.name}-details`}>
                          <td colSpan={7} className="p-0">
                            <CampaignProductDetails
                              marketplaces={product.marketplaces}
                            />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

function Metric({
  icon: Icon,
  title,
  value,
  change,
}: {
  icon: typeof CircleDollarSign;
  title: string;
  value: string;
  change?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex flex-col gap-4">
        <div className="flex flex-row justify-between">
          <div className="flex flex-row items-center gap-2">
            <Icon className="h-4 w-4 text-slate-500" />
            <p className="text-sm font-medium text-slate-500">
              {title}
            </p>
          </div>
          <MoreHorizontal className="h-4 w-4 text-slate-400" />
        </div>
        <h1 className="text-3xl font-bold">
          {value}
        </h1>
        <div className="hidden flex-row items-center gap-2">
          <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-600">
            <ArrowUpRight className="mr-0.5 h-3 w-3" />
            {change ?? "—"}
          </span>
          <p className="text-sm text-slate-500">
            este mês
          </p>
        </div>
      </div>
    </Card>
  );
}
