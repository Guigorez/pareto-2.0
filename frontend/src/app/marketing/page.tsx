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
export type DateRange = { start: string; end: string };
import {
  ArrowUpRight,
  Briefcase,
  ChevronDown,
  CircleDollarSign,
  Filter,
  MoreHorizontal,
  Percent,
  Sparkles,
  Target,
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
import { GuilherminaChat } from "@/components/modules/marketing/GuilherminaChat";
import { AdsWeeklyPlanner } from "@/components/modules/sales/AdsWeeklyPlanner";

const RIBBON_LABEL_X = [200, 400, 600, 800] as const;
const RIBBON_COLORS = [
  "#c8c2fa",
  "#aea6f2",
  "#9086eb",
  "#7165e2",
  "#5548d5",
] as const;

function createRibbonPath(
  index: number,
  startHeight: number,
  endHeight: number,
) {
  const startX = index * 200;
  const endX = startX + 200;
  const topStart = 80 - startHeight / 2;
  const topEnd = 80 - endHeight / 2;
  const bottomStart = 80 + startHeight / 2;
  const bottomEnd = 80 + endHeight / 2;

  return `M${startX} ${topStart} C${startX + 55} ${topStart - 14} ${endX - 75} ${topEnd + 14} ${endX} ${topEnd} L${endX} ${bottomEnd} C${endX - 75} ${bottomEnd - 14} ${startX + 55} ${bottomStart + 14} ${startX} ${bottomStart} Z`;
}

export default function MarketingPage() {
  const [performancePeriod, setPerformancePeriod] = useState<string | null>(
    "month",
  );
  const currentMonth = useMemo(() => new Date(), []);
  const [customPerformanceRange, setCustomPerformanceRange] =
    useState<DateRange | null>(null);
  const monthKey = useMemo(
    () => formatDate(currentMonth).slice(0, 7),
    [currentMonth],
  );
  const monthlyQueries = useAdsMonthlyGrid(currentMonth);
  const marketingGrid = useMemo(
    () => monthlyQueries.flatMap((query) => query.data ?? []),
    [monthlyQueries],
  );
  const isMarketingLoading = monthlyQueries.some((query) => query.isLoading);
  const performanceRange = useMemo(() => {
    const currentDate = new Date(currentMonth);
    const formatRangeDate = (date: Date): DateRange["start"] =>
      formatDate(date) as DateRange["start"];

    if (performancePeriod === "period") {
      const start = getMonday(currentDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { start: formatRangeDate(start), end: formatRangeDate(end) };
    }

    if (performancePeriod === "year") {
      return {
        start: formatRangeDate(new Date(currentDate.getFullYear(), 0, 1)),
        end: formatRangeDate(new Date(currentDate.getFullYear(), 11, 31)),
      };
    }

    if (performancePeriod === "custom" && customPerformanceRange) {
      return customPerformanceRange;
    }

    return {
      start: formatRangeDate(
        new Date(currentDate.getFullYear(), currentDate.getMonth(), 1),
      ),
      end: formatRangeDate(
        new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0),
      ),
    };
  }, [currentMonth, customPerformanceRange, performancePeriod]);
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
  const kpis = useMemo(() => {
    const totals = { spend: 0, orders: 0, adsRevenue: 0, totalRevenue: 0 };

    marketingGrid.forEach((row) => {
      row.days
        .filter((day) => day.date.startsWith(monthKey))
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
  }, [marketingGrid, monthKey]);
  const valueOrLoading = (value: string) => (isMarketingLoading ? "—" : value);

  return (
    <div className="w-full min-h-screen bg-background text-foreground pb-12">
      {/* Top Action Bar */}
      <div className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border/40 py-3 mb-6">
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
        </div>
      </div>

      <div className="flex flex-col gap-6 w-full">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Investimento em Ads */}
          <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
              <span className="text-xs font-medium text-muted-foreground">Investimento em Ads</span>
              <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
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
              <CircleDollarSign className="h-3.5 w-3.5 text-muted-foreground" />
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
              <Target className="h-3.5 w-3.5 text-muted-foreground" />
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
              <Percent className="h-3.5 w-3.5 text-muted-foreground" />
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

        {/* Middle Row: Performance de Campanhas & Calendário */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="h-full min-w-0">
            <div className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs h-full flex flex-col">
              {/* Header Bar */}
              <div className="px-6 py-4 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-foreground tracking-tight">
                    Performance de Campanhas
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Evolução de investimento diário e pedidos gerados por Ads
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ToggleGroup
                    type="single"
                    value={performancePeriod || ""}
                    onValueChange={(val) => { if (val) setPerformancePeriod(val); }}
                    className="bg-muted/60 p-0.5 rounded-lg border border-border/40"
                  >
                    <ToggleGroupItem value="period" className="text-xs px-2.5 py-1 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs">Período Atual</ToggleGroupItem>
                    <ToggleGroupItem value="month" className="text-xs px-2.5 py-1 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs">Mês Atual</ToggleGroupItem>
                    <ToggleGroupItem value="year" className="text-xs px-2.5 py-1 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs">Ano Atual</ToggleGroupItem>
                    <ToggleGroupItem value="custom" className="text-xs px-2.5 py-1 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs">Personalizar</ToggleGroupItem>
                  </ToggleGroup>
                  {performancePeriod === "custom" && (
                    <div className="flex items-center gap-2">
                      <Input
                        type="date"
                        className="h-8 text-xs bg-background"
                        value={customPerformanceRange?.start || ""}
                        onChange={(e) => setCustomPerformanceRange(prev => ({ ...prev, start: e.target.value, end: prev?.end || "" }))}
                        max={formatDate(currentMonth)}
                      />
                      <Input
                        type="date"
                        className="h-8 text-xs bg-background"
                        value={customPerformanceRange?.end || ""}
                        onChange={(e) => setCustomPerformanceRange(prev => ({ ...prev, start: prev?.start || "", end: e.target.value }))}
                        max={formatDate(currentMonth)}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Chart Content */}
              <div className="p-6 flex-1 flex flex-col justify-center">
                <CampaignPerformanceChart
                  grid={performanceGrid}
                  range={performanceRange}
                  isLoading={isPerformanceLoading}
                />
              </div>
            </div>
          </div>

          <div className="relative h-full min-h-[320px]">
            <div className="absolute inset-0">
              <MarketplaceCalendar className="h-full" />
            </div>
          </div>
        </div>

        {/* Bottom Row: Planejamento / Tabela de Campanhas & Chat IA */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <CampaignTable />
          </div>
          <div className="relative h-full min-h-[440px]">
            <div className="absolute inset-0">
              <GuilherminaChat />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CampaignPerformanceChart({
  grid,
  range,
  isLoading,
}: {
  grid: ReturnType<typeof useAdsWeeklyGrid>["data"];
  range: DateRange;
  isLoading: boolean;
}) {
  const safeGrid = grid ?? [];
  const chartData = useMemo(() => {
    const byDay = new Map<
      string,
      { date: string; spent: number; orders: number; impressions: number }
    >();

    safeGrid.forEach((row) => {
      row.days
        .filter((day) => day.date >= range.start && day.date <= range.end)
        .forEach((day) => {
          const current = byDay.get(day.date) ?? {
            date: day.date,
            spent: 0,
            orders: 0,
            impressions: 0,
          };
          current.spent += day.spent || 0;
          current.orders += day.orders_with_ads || 0;
          current.impressions += day.impressions || 0;
          byDay.set(day.date, current);
        });
    });

    return Array.from(byDay.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((day) => ({
        ...day,
        label: new Intl.DateTimeFormat("pt-BR", {
          day: "2-digit",
          month: "short",
        }).format(new Date(`${day.date}T12:00:00`)),
      }));
  }, [range, safeGrid]);
  const isDenseSeries = chartData.length > 31;
  const barSize = chartData.length > 90 ? 3 : chartData.length > 31 ? 6 : 22;
  const xAxisInterval = Math.max(0, Math.ceil(chartData.length / 9) - 1);

  return (
    <div className="h-56 w-full">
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
            margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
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
            <YAxis yAxisId="spend" hide />
            <YAxis yAxisId="orders" orientation="right" hide />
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
              formatter={(value, name) => {
                if (name === "Investimento") {
                  return [formatCurrency(Number(value)), name];
                }
                return [`${Number(value).toLocaleString("pt-BR")} ped.`, name];
              }}
            />
            <Bar
              yAxisId="spend"
              dataKey="spent"
              name="Investimento"
              fill="#18181b"
              radius={[4, 4, 0, 0]}
              barSize={barSize}
              isAnimationActive={false}
            />
            <Line
              yAxisId="orders"
              type="monotone"
              dataKey="orders"
              name="Pedidos por Ads"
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
  );
}

function CampaignFunnel({
  grid,
  isLoading,
}: {
  grid: ReturnType<typeof useAdsWeeklyGrid>["data"];
  isLoading: boolean;
}) {
  const safeGrid = grid ?? [];
  const funnel = useMemo(() => {
    const totals = safeGrid.reduce(
      (summary, row) => {
        summary.impressions += row.weekly_impressions || 0;
        summary.clicks += row.weekly_clicks || 0;
        summary.carts += row.days.reduce(
          (total, day) => total + (day.add_to_cart || 0),
          0,
        );
        summary.orders += row.total_orders_with_ads || 0;
        summary.items += row.weekly_items_sold || 0;
        return summary;
      },
      { impressions: 0, clicks: 0, carts: 0, orders: 0, items: 0 },
    );

    return [
      {
        label: "Impressões",
        raw: totals.impressions,
      },
      {
        label: "Cliques",
        raw: totals.clicks,
      },
      {
        label: "Carrinhos",
        raw: totals.carts,
      },
      {
        label: "Pedidos por Ads",
        raw: totals.orders,
      },
      {
        label: "Itens vendidos",
        raw: totals.items,
      },
    ];
  }, [safeGrid]);

  const hasData = funnel.some((stage) => stage.raw > 0);
  const flowLabels = useMemo(() => {
    const ctr = (funnel[1].raw / Math.max(funnel[0].raw, 1)) * 100;
    const cartRate = (funnel[2].raw / Math.max(funnel[1].raw, 1)) * 100;
    const conversion = (funnel[3].raw / Math.max(funnel[2].raw, 1)) * 100;
    const itemsPerOrder = funnel[4].raw / Math.max(funnel[3].raw, 1);
    return [
      `CTR ${ctr.toFixed(1).replace(".", ",")}%`,
      `Carrinho ${cartRate.toFixed(1).replace(".", ",")}%`,
      `CVR ${conversion.toFixed(1).replace(".", ",")}%`,
      `${itemsPerOrder.toFixed(1).replace(".", ",")} itens/pedido`,
    ];
  }, [funnel]);
  const ribbonSegments = useMemo(() => {
    const maximum = Math.max(...funnel.map((stage) => stage.raw), 1);
    const maximumLog = Math.log10(maximum + 1);
    const stageHeights = funnel.map((stage) => {
      const relativeSize = Math.log10(stage.raw + 1) / maximumLog;

      // A escala logarítmica mantém legíveis as etapas finais do funil,
      // mesmo quando a diferença entre impressões e pedidos é grande.
      return 30 + relativeSize * 70;
    });

    return RIBBON_COLORS.map((color, index) => ({
      color,
      path: createRibbonPath(
        index,
        stageHeights[index],
        stageHeights[index + 1] ?? stageHeights[index],
      ),
    }));
  }, [funnel]);

  return (
    <div className="h-36 rounded-xl border border-slate-100 bg-white px-3 py-2">
      {isLoading ? (
        <div className="flex h-full items-center justify-center text-xs text-slate-400">
          Carregando desempenho...
        </div>
      ) : !hasData ? (
        <div className="flex h-full items-center justify-center text-xs text-slate-400">
          Sem dados de desempenho para o perÃ­odo.
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between">
          <div className="h-32 w-full">
            <svg
              viewBox="0 0 1000 160"
              className="h-full w-full"
              role="img"
              aria-label="Funil de performance de campanhas"
              preserveAspectRatio="none"
            >
              <defs>
                <pattern
                  id="ribbonGrid"
                  width="16"
                  height="16"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 16 0 L 0 0 0 16"
                    fill="none"
                    stroke="white"
                    strokeOpacity="0.17"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              {ribbonSegments.map((segment) => (
                <g key={segment.color}>
                  <path d={segment.path} fill={segment.color} />
                  <path d={segment.path} fill="url(#ribbonGrid)" />
                </g>
              ))}
              {flowLabels.map((label, index) => {
                const x = RIBBON_LABEL_X[index];
                const width = Math.max(54, label.length * 6 + 16);
                return (
                  <g key={label}>
                    <rect
                      x={x - width / 2}
                      y="68"
                      width={width}
                      height="24"
                      rx="12"
                      fill="white"
                    />
                    <text
                      x={x}
                      y="84"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      fill="#64748b"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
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
