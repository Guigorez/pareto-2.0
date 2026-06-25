"use client";

import { useMemo } from "react";
import { InventoryItem } from "@/types/inventory";
import { useProductChannelStats, useProductTrends, useSalesDashboard } from "@/hooks/use-sales";
import { useProductProfileCatalog } from "@/hooks/use-product-profile";
import { getChannelBrand, formatBRL } from "./channelUtils";
import { Package, Clock, Truck, MapPin, Loader2 } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Area, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface TerminalProductPanelProps {
  product?: InventoryItem | null;
  startDate?: Date;
  endDate?: Date;
}

export function TerminalProductPanel({ product, startDate, endDate }: TerminalProductPanelProps) {
  const { data: channelStats, isLoading: isChannelsLoading } = useProductChannelStats(product?.sku || "", startDate, endDate);
  
  const { data: profiles } = useProductProfileCatalog(product?.sku, true);
  const profile = profiles?.find((p) => p.product_sku === product?.sku) || profiles?.[0];
  const imageUrl = profile?.image_url;

  const { data: trends, isLoading: isTrendsLoading } = useProductTrends({ endDate: endDate || new Date(), top_n: 100 });
  const { data: dashboardData, isLoading: isDashboardLoading } = useSalesDashboard({ startDate, endDate, enabled: product?.sku === "ALL" });

  const chartData = useMemo(() => {
    if (!product) return [];
    
    if (product.sku === "ALL" && dashboardData?.kpi_series) {
      const revSeries = dashboardData.kpi_series.total_revenue;
      const ordSeries = dashboardData.kpi_series.total_orders;
      return revSeries.map((pt, i) => {
        const [year, month, day] = pt.date.split("-").map(Number);
        const dateObj = new Date(year, month - 1, day);
        return {
          date: format(dateObj, "dd/MM", { locale: ptBR }),
          revenue: pt.value,
          orders: ordSeries[i]?.value || 0,
        };
      });
    }

    if (!trends) return [];
    const trend = trends.find(t => t.product_name.trim().toLowerCase() === product.product_name?.trim().toLowerCase());
    
    if (trend) {
      return trend.series.map(point => {
        const [year, month, day] = point.date.split("-").map(Number);
        const dateObj = new Date(year, month - 1, day);
        return {
          date: format(dateObj, "dd/MM", { locale: ptBR }),
          revenue: point.revenue,
          orders: point.items,
        };
      });
    }
    return [];
  }, [trends, product]);

  const processedData = useMemo(() => {
    if (!channelStats?.length) return [];
    const totalRev = channelStats.reduce((s, c) => s + c.total_revenue, 0);

    return channelStats
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .map((stat, idx) => {
        const brand = getChannelBrand(stat.channel);
        const marg = stat.margin_amount ?? stat.total_revenue * (stat.margin_percent ?? 0) / 100;
        const share = totalRev > 0 ? (stat.total_revenue / totalRev) * 100 : 0;
        const ticket = stat.orders_count > 0 ? stat.total_revenue / stat.orders_count : 0;
        const abcCurve = share > 30 ? "A" : share > 12 ? "B" : "C";
        return { ...stat, brand, marg, share, ticket, abcCurve, rank: idx + 1 };
      });
  }, [channelStats]);

  const totals = useMemo(() => {
    if (!channelStats?.length) return null;
    const rev = channelStats.reduce((s, c) => s + c.total_revenue, 0);
    const marg = channelStats.reduce((s, c) => s + (c.margin_amount ?? c.total_revenue * (c.margin_percent ?? 0) / 100), 0);
    const orders = channelStats.reduce((s, c) => s + c.orders_count, 0);
    const items = channelStats.reduce((s, c) => s + c.items_sold, 0);
    return { rev, marg, margPct: rev > 0 ? (marg / rev) * 100 : 0, orders, items, ticket: orders > 0 ? rev / orders : 0 };
  }, [channelStats]);

  const stockMetrics = useMemo(() => {
    if (!product || !channelStats) return { stockDays: 0 };
    const totalItems = channelStats.reduce((s, c) => s + c.items_sold, 0);
    const daysDiff = startDate && endDate
      ? Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)))
      : 30;
    const dailySales = totalItems / daysDiff;
    const stockDays = Math.round((product.quantity || 0) / (dailySales || 1));
    return { stockDays };
  }, [product, channelStats, startDate, endDate]);

  if (!product) return null;
  if (isChannelsLoading || isTrendsLoading || isDashboardLoading) {
    return (
      <div className="flex h-96 items-center justify-center bg-white border border-slate-200">
        <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
      </div>
    );
  }

  return (
    <div className="flex flex-col bg-white min-h-full animate-in fade-in duration-500 overflow-hidden border border-slate-200 shadow-sm">
      {/* ═══ TOP STRIP: Product + KPIs ═══ */}
      <div className="flex flex-col md:flex-row border-b border-slate-200 bg-slate-50/50">
        {/* Product info */}
        <div className="flex items-center gap-5 px-8 py-5 md:border-r border-slate-200 md:w-[420px] shrink-0">
          <div className="w-20 h-20 shrink-0 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shadow-sm">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt={product.product_name} className="w-full h-full object-contain p-1.5" />
            ) : (
              <Package className="w-8 h-8 text-slate-300" />
            )}
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="text-base font-semibold text-slate-900 tracking-tight leading-snug truncate" title={product.product_name}>{product.product_name}</h2>
            <span className="font-mono text-slate-500 text-[10px] tracking-widest uppercase">{product.sku}</span>
            <div className="flex flex-wrap gap-3 mt-1 text-[10px]">
              <span className="text-slate-500 flex items-center gap-1 font-medium" title="Estoque Padrão"><Package className="w-3 h-3 text-slate-400" />{new Intl.NumberFormat('pt-BR').format(product.quantity)}</span>
              <span className="text-slate-500 flex items-center gap-1 font-medium" title="Cobertura de Estoque"><Clock className="w-3 h-3 text-slate-400" />{stockMetrics.stockDays}d</span>
              <span className="text-slate-500 flex items-center gap-1 font-medium" title="Reservados + Full"><Truck className="w-3 h-3 text-slate-400" />{new Intl.NumberFormat('pt-BR').format(product.reserved || 0)}</span>
            </div>
          </div>
        </div>

        {/* KPI strip */}
        <div className="flex-1 flex flex-wrap items-center gap-0">
          {[
            { label: "Receita", value: totals ? formatBRL(totals.rev) : "R$ 0,00", color: "text-slate-900" },
            { label: "Margem R$", value: totals ? formatBRL(totals.marg) : "R$ 0,00", color: "text-emerald-600" },
            { label: "Margem %", value: totals ? `${totals.margPct.toFixed(1)}%` : "0%", color: "text-emerald-600" },
            { label: "Qtd Total", value: totals ? `${totals.items}` : "0", color: "text-slate-600" },
            { label: "Pedidos", value: totals ? `${totals.orders}` : "0", color: "text-slate-600" },
            { label: "Ticket", value: totals ? formatBRL(totals.ticket) : "R$ 0,00", color: "text-slate-600" },
          ].map(({ label, value, color }) => (
            <div key={label} className="flex flex-col gap-0.5 px-6 py-4 border-r border-slate-200 last:border-r-0">
              <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
              <span className={`font-mono text-base font-semibold tabular-nums ${color}`}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ═══ SALES CHART (Composed: bars + line) ═══ */}
      <div className="border-b border-slate-200 px-6 py-5 bg-white">
        <span className="text-slate-400 text-[10px] font-bold uppercase tracking-widest font-mono mb-4 block">Evolução de Vendas</span>
        {chartData.length === 0 ? (
          <div className="flex h-32 flex-col items-center justify-center text-slate-400">
             <span className="text-xs font-mono font-medium uppercase tracking-widest text-slate-400">Sem dados de evolução no período</span>
          </div>
        ) : (
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>

                <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 9, fontWeight: 500 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis yAxisId="rev" tick={{ fill: "#64748b", fontSize: 9, fontWeight: 500 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="ord" orientation="right" tick={{ fill: "#94a3b8", fontSize: 9, fontWeight: 500 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, fontSize: 11, boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)" }}
                  labelStyle={{ color: "#64748b", fontWeight: 500, marginBottom: 4 }}
                  formatter={(v: any, name: any) => [name === "revenue" ? formatBRL(v) : v, name === "revenue" ? "Receita" : "Itens Vendidos"]}
                />
                <Bar yAxisId="ord" dataKey="orders" fill="#0f172a" fillOpacity={0.04} radius={[2, 2, 0, 0]} />
                <Area yAxisId="rev" type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={1.5} fill="#3b82f6" fillOpacity={0.04} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ═══ MARKETPLACE GRID — tall cards with brand banner ═══ */}
      {processedData.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center text-slate-400 p-8 bg-slate-50">
          <span className="font-medium text-slate-500">Nenhum dado de canal encontrado</span>
          <span className="text-xs mt-2 font-mono uppercase font-medium tracking-widest text-slate-400">Sem vendas no período</span>
        </div>
      ) : (
        <div className="flex flex-col border border-slate-200 overflow-hidden bg-white shadow-sm">
          {processedData.map((ch, i) => {
            const share = totals && totals.rev > 0 ? (ch.total_revenue / totals.rev) * 100 : 0;
            const abcCurve = share > 30 ? "A" : share > 12 ? "B" : "C";
            const marginPct = ch.margin_percent ?? 0;
            const isProfitable = marginPct > 0;

            return (
              <div
                key={ch.channel}
                className="group flex flex-col xl:flex-row border-b border-slate-100 last:border-b-0 hover:bg-slate-50 transition-colors"
              >
                {/* Brand Banner */}
                <div
                  className="relative flex items-center justify-center shrink-0 overflow-hidden xl:w-[220px]"
                  style={{ minHeight: 120, background: ch.brand.hex }}
                >
                  {ch.brand.logo && (
                    <img
                      src={ch.brand.logo}
                      alt={ch.brand.fallbackName}
                      className="h-10 w-auto max-w-[160px] object-contain transition-transform duration-500 group-hover:scale-105 drop-shadow-sm"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        const fallbackSpan = e.currentTarget.parentElement?.querySelector('.logo-fallback-text') as HTMLElement;
                        if (fallbackSpan) fallbackSpan.style.display = '-webkit-box';
                      }}
                    />
                  )}
                  <span 
                    className={cn(
                      "logo-fallback-text font-black text-lg tracking-[0.1em] uppercase px-4 text-center drop-shadow-sm break-words line-clamp-3",
                      ch.brand.textOnBg === "light" ? "text-white" : "text-slate-800"
                    )}
                    style={{ display: ch.brand.logo ? 'none' : '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                  >
                    {ch.brand.fallbackName || ch.channel || "OUTROS"}
                  </span>
                  <div className={cn(
                    "absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shadow-sm",
                    "bg-white/90 text-slate-900"
                  )}>
                    {abcCurve}
                  </div>
                  <div className="absolute top-3 left-3 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/20 backdrop-blur-sm text-white shadow-sm">
                    #{i + 1}
                  </div>
                </div>

                {/* Data zone */}
                <div className="flex-1 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-6 gap-y-6 p-6">
                  {/* Revenue */}
                  <div className="flex flex-col gap-0.5 min-w-[140px]">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">Faturamento</span>
                    <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">{formatBRL(ch.total_revenue)}</span>
                  </div>

                  {/* Margin */}
                  <div className="flex flex-col gap-0.5 min-w-[120px]">
                    <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">Margem</span>
                    <div className="flex items-baseline gap-2">
                      <span className={`font-mono text-lg font-semibold tabular-nums ${isProfitable ? "text-emerald-600" : "text-rose-500"}`}>
                        {marginPct.toFixed(1)}%
                      </span>
                      <span className="font-mono text-[10px] font-medium text-slate-500 tabular-nums">{formatBRL(ch.marg)}</span>
                    </div>
                  </div>

                  {/* Qtd Vendida e Ticket */}
                  <div className="flex gap-8 min-w-[160px]">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">Ticket</span>
                      <span className="font-mono text-base font-medium text-slate-700 tabular-nums">{formatBRL(ch.ticket)}</span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">Qtd Vendida</span>
                      <span className="font-mono text-base font-medium text-slate-700 tabular-nums">{ch.items_sold}</span>
                    </div>
                  </div>

                  {/* Top Cities */}
                  {ch.top_cities && ch.top_cities.length > 0 ? (
                    <div className="flex flex-col gap-1.5 min-w-[180px] xl:flex-1">
                      <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1">
                        <MapPin className="w-2.5 h-2.5" /> Principais Cidades
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ch.top_cities.slice(0, 4).map((city: string) => (
                          <span key={city} className="text-[10px] px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-600 font-medium">
                            {city}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="xl:flex-1 min-w-[180px]" />
                  )}

                  {/* Share indicator */}
                  <div className="flex flex-col items-end gap-1.5 ml-auto w-24 shrink-0">
                    <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{share.toFixed(0)}%</span>
                    <div className="w-full h-[4px] bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${share}%`, background: ch.brand.hex }} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
