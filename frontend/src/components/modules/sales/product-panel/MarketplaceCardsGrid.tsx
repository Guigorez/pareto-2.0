"use client";

import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown, Minus, Loader2 } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { InventoryItem } from "@/types/inventory";
import { useProductChannelStats } from "@/hooks/use-sales";

interface MarketplaceCardsGridProps {
  product?: InventoryItem | null;
}

const getChannelColor = (channelName: string) => {
  const name = channelName.toLowerCase();
  if (name.includes('mercado livre') || name.includes('meli')) return "bg-yellow-400";
  if (name.includes('shopee')) return "bg-orange-500";
  if (name.includes('amazon')) return "bg-slate-900";
  if (name.includes('magalu')) return "bg-blue-600";
  if (name.includes('shein')) return "bg-slate-800";
  if (name.includes('tiktok')) return "bg-teal-500";
  if (name.includes('venda manual') || name.includes('manual') || name.includes('site') || name.includes('loja')) return "bg-black";
  return "bg-slate-400";
};

export function MarketplaceCardsGrid({ product }: MarketplaceCardsGridProps) {
  const searchParams = useSearchParams();
  const startDateStr = searchParams.get('start_date');
  const endDateStr = searchParams.get('end_date');
  
  const startDate = startDateStr ? new Date(startDateStr) : undefined;
  const endDate = endDateStr ? new Date(endDateStr) : undefined;

  const { data: channelStats, isLoading } = useProductChannelStats(product?.sku || "", startDate, endDate);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val || 0);

  const processedData = useMemo(() => {
    if (!channelStats || channelStats.length === 0) return [];
    
    // Calculate total metrics for GERAL
    const totalRev = channelStats.reduce((acc, curr) => acc + curr.total_revenue, 0);
    const totalOrders = channelStats.reduce((acc, curr) => acc + curr.orders_count, 0);
    const totalItems = channelStats.reduce((acc, curr) => acc + curr.items_sold, 0);
    const totalMarginVal = channelStats.reduce((acc, curr) => acc + (curr.margin_amount ?? (curr.margin_percent ? curr.total_revenue * (curr.margin_percent / 100) : 0)), 0);
    
    const overallMarginPercent = totalRev > 0 ? (totalMarginVal / totalRev) * 100 : 0;
    const overallTicket = totalOrders > 0 ? totalRev / totalOrders : 0;

    const channels = channelStats
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .map((stat, index) => {
        const share = totalRev > 0 ? stat.total_revenue / totalRev : 0;
        let curvaAbc: 'A' | 'B' | 'C' = 'C';
        if (share > 0.4) curvaAbc = 'A';
        else if (share > 0.15) curvaAbc = 'B';
        
        const margemReal = stat.margin_amount ?? (stat.margin_percent ? stat.total_revenue * (stat.margin_percent / 100) : 0);
        const ticketMedio = stat.orders_count > 0 ? stat.total_revenue / stat.orders_count : 0;

        return {
          id: stat.channel,
          name: stat.channel,
          color: getChannelColor(stat.channel),
          metrics: {
            faturamento: stat.total_revenue,
            margemReal: margemReal,
            margemPercent: stat.margin_percent || 0,
            qtdVendida: stat.items_sold,
            ticketMedio: ticketMedio,
            curvaAbc: curvaAbc,
          },
          // Just randomizing trend for now since we don't have historical comparison per channel in this endpoint
          trend: index % 2 === 0 ? 'up' : 'down' as 'up'|'down'|'neutral',
          topCities: stat.top_cities || [],
        };
      });

    const geralCard = {
      id: 'GERAL',
      name: 'GERAL',
      color: 'bg-black',
      metrics: {
        faturamento: totalRev,
        margemReal: totalMarginVal,
        margemPercent: overallMarginPercent,
        qtdVendida: totalItems,
        ticketMedio: overallTicket,
        curvaAbc: 'A' as const,
      },
      trend: 'up' as const,
      topCities: [],
    };

    return [geralCard, ...channels];
  }, [channelStats]);

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center border border-slate-200 bg-white rounded-xl">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (processedData.length === 0) {
    return (
      <div className="flex h-40 flex-col items-center justify-center border border-slate-200 bg-slate-50 rounded-xl text-slate-500">
        <span className="font-medium">Nenhum dado de canal encontrado</span>
        <span className="text-xs">Este produto pode não ter tido vendas recentes.</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {processedData.map((channel) => {
        const isLightColor = channel.color.includes('yellow') || channel.color.includes('amber') || channel.color.includes('slate-100') || channel.color.includes('slate-50');
        const headerTextColor = isLightColor ? "text-slate-900" : "text-white";
        const trendIconColor = isLightColor ? "text-slate-700" : "text-white/90";

        return (
          <div
            key={channel.id}
            className={cn(
              "group relative flex flex-col bg-white border border-slate-200 overflow-hidden",
              channel.id === 'GERAL' && "md:col-span-2 lg:col-span-2"
            )}
          >
            {/* Header Banner */}
            <div className={cn("px-4 h-16 flex items-center justify-between border-b border-slate-100", channel.color, headerTextColor)}>
              <div className="flex-1 flex items-center justify-start">
                {channel.name.toLowerCase().includes('shopee') ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src="/images/shopee_logo2_cropped.png" 
                      alt="Shopee" 
                      className="w-[760px] max-w-full h-auto max-h-11 object-contain"
                    />
                  </>
                ) : channel.name.toLowerCase().includes('mercado livre') || channel.name.toLowerCase().includes('meli') ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src="/images/meli_logo_cropped.png" 
                      alt="Mercado Livre" 
                      className="w-[760px] max-w-full h-auto max-h-11 object-contain"
                    />
                  </>
                ) : channel.name.toLowerCase().includes('magalu') ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src="/images/magalu_logo_cropped.png" 
                      alt="Magalu" 
                      className="w-[760px] max-w-full h-auto max-h-11 object-contain"
                    />
                  </>
                ) : channel.name.toLowerCase().includes('amazon') ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src="/images/amazon_logo2_cropped.png" 
                      alt="Amazon" 
                      className="w-[760px] max-w-full h-auto max-h-11 object-contain"
                    />
                  </>
                ) : channel.name === 'GERAL' ? (
                  <span className="font-black tracking-[0.3em] text-xl uppercase">Geral</span>
                ) : channel.name.toLowerCase().includes('venda manual') || channel.name.toLowerCase().includes('manual') || channel.name.toLowerCase().includes('site') || channel.name.toLowerCase().includes('loja') ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img 
                      src="/images/novoon_logo.png" 
                      alt={channel.name} 
                      className="w-[760px] max-w-full h-auto max-h-11 object-contain"
                    />
                  </>
                ) : (
                  <h3 className="font-bold tracking-tight text-sm uppercase">{channel.name}</h3>
                )}
              </div>
              <div className="flex items-center">
                {channel.trend === 'up' && <TrendingUp className={cn("h-4 w-4", trendIconColor)} />}
                {channel.trend === 'down' && <TrendingDown className={cn("h-4 w-4", trendIconColor)} />}
                {channel.trend === 'neutral' && <Minus className={cn("h-4 w-4", trendIconColor)} />}
              </div>
            </div>

            {/* Metrics Content */}
            <div className="p-4 flex-1">
              <div className="grid grid-cols-2 gap-y-4 gap-x-2">
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Faturamento</span>
                  <span className="text-sm font-semibold text-slate-900">{formatCurrency(channel.metrics.faturamento)}</span>
                </div>
                
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Margem R$</span>
                  <span className="text-sm font-semibold text-emerald-600">{formatCurrency(channel.metrics.margemReal)}</span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Qtd Vendida</span>
                  <span className="text-sm font-medium text-slate-700">{channel.metrics.qtdVendida} un</span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Ticket Médio</span>
                  <span className="text-sm font-medium text-slate-700">{formatCurrency(channel.metrics.ticketMedio)}</span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Margem %</span>
                  <span className="text-sm font-medium text-slate-700">{channel.metrics.margemPercent.toFixed(1)}%</span>
                </div>

                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Curva ABC</span>
                  <span className={cn(
                    "text-xs font-bold px-1.5 py-0.5 rounded w-max",
                    channel.metrics.curvaAbc === 'A' ? "bg-emerald-100 text-emerald-700" :
                    channel.metrics.curvaAbc === 'B' ? "bg-amber-100 text-amber-700" :
                    "bg-rose-100 text-rose-700"
                  )}>
                    {channel.metrics.curvaAbc}
                  </span>
                </div>
              </div>

              {channel.topCities && channel.topCities.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mb-2">Principais Cidades</span>
                  <div className="flex flex-wrap gap-1.5">
                    {channel.topCities.map((city, idx) => (
                      <span key={idx} className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200 truncate max-w-[120px]" title={city}>
                        {city}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
