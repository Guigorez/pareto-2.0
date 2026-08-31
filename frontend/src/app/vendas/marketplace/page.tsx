'use client'

import { useSalesDashboard } from "@/hooks/use-sales"
import { subDays } from "date-fns"
import { useMemo } from "react"
import { formatCurrencyWithCents } from "@/lib/utils"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { Loader2, ArrowUpRight, ArrowDownRight, MoreHorizontal, ShoppingBag } from "lucide-react"

import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

const MARKETPLACE_CONFIG: Record<string, { color: string, initials: string, logoBg: string, logoText: string }> = {
    'Mercado Livre': { color: '#fbbf24', initials: 'ML', logoBg: '#fef08a', logoText: '#854d0e' }, // Yellow
    'Shopee': { color: '#f97316', initials: 'SH', logoBg: '#ffedd5', logoText: '#9a3412' }, // Orange
    'Amazon': { color: '#0f172a', initials: 'AM', logoBg: '#e2e8f0', logoText: '#0f172a' }, // Slate/Black
    'Magalu': { color: '#3b82f6', initials: 'MG', logoBg: '#dbeafe', logoText: '#1e40af' }, // Blue
    'Shein': { color: '#000000', initials: 'SN', logoBg: '#e5e5e5', logoText: '#000000' }, // Black
    'Site': { color: '#10b981', initials: 'ST', logoBg: '#d1fae5', logoText: '#065f46' }, // Emerald
    'Nuvemshop': { color: '#10b981', initials: 'NV', logoBg: '#d1fae5', logoText: '#065f46' }, // Emerald
}

const getMarketplaceConfig = (name: string) => {
    for (const key of Object.keys(MARKETPLACE_CONFIG)) {
        if (name.toLowerCase().includes(key.toLowerCase())) {
            return MARKETPLACE_CONFIG[key];
        }
    }
    return { color: '#64748b', initials: name.substring(0,2).toUpperCase(), logoBg: '#f1f5f9', logoText: '#334155' };
}

export default function MarketplacePage() {
    const { startDate, endDate } = useMemo(() => {
        const start = subDays(new Date(), 30);
        start.setHours(0,0,0,0);
        const end = new Date();
        end.setHours(23,59,59,999);
        return { startDate: start, endDate: end };
    }, []);

    const { data, isLoading } = useSalesDashboard({ startDate, endDate });

    const chartData = useMemo(() => {
        if (!data?.kpi_series) return [];
        const rev = data.kpi_series.total_revenue || [];
        const cost = data.kpi_series.average_cost || []; 

        return rev.map((r, i) => {
            const d = new Date(r.date);
            const costValue = cost[i]?.value ?? (r.value * 0.4); 
            return {
                date: r.date,
                formattedDate: isNaN(d.getTime()) ? r.date : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
                faturamento: r.value,
                cmv: costValue
            };
        });
    }, [data?.kpi_series]);

    const totais = useMemo(() => {
        if (!chartData.length) return { faturamento: 0, cmv: 0, difFat: 0, difCmv: 0 };
        const faturamento = chartData.reduce((acc, curr) => acc + curr.faturamento, 0);
        const cmv = chartData.reduce((acc, curr) => acc + curr.cmv, 0);
        return { faturamento, cmv, difFat: 12.5, difCmv: -2.3 };
    }, [chartData]);

    if (isLoading) {
        return (
            <div className="flex min-h-dvh items-center justify-center px-4">
                <Loader2 className="h-8 w-8 animate-spin text-slate-500" />
            </div>
        )
    }

    const channels = data?.channel_performance || [];
    const sortedChannels = [...channels].sort((a, b) => b.revenue - a.revenue);

    return (
        <div className="flex w-full flex-col gap-5 pb-[env(safe-area-inset-bottom)] sm:gap-8">

            {/* 1. Top Row: Marketplace Cards */}
            <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-4 hidden-scrollbar">
                {sortedChannels.map((channel) => {
                    const config = getMarketplaceConfig(channel.channel_name);
                    const margin = channel.margin_percent;
                    const isPositive = margin >= 0;

                    return (
                        <div key={channel.channel_name} className="w-[min(280px,calc(100vw-3rem))] shrink-0 snap-start">
                            <Card className="p-4 sm:p-6">
                                <div className="flex flex-col gap-4">
                                    <div className="flex flex-row gap-3 items-center">
                                        <div style={{
                                            backgroundColor: config.logoBg,
                                            color: config.logoText,
                                        }} className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm">
                                            {config.initials}
                                        </div>
                                        <p className="text-base font-bold">{channel.channel_name}</p>
                                    </div>
                                    
                                    <div className="flex flex-col gap-3">
                                        <div className="flex flex-row justify-between items-center">
                                            <p className="text-sm text-muted-foreground">Faturamento</p>
                                            <p className="text-base font-bold">{formatCurrencyWithCents(channel.revenue)}</p>
                                        </div>
                                        <div className="flex flex-row justify-between items-center">
                                            <p className="text-sm text-muted-foreground">Margem (Lucro)</p>
                                            <div className="flex flex-row gap-1 items-center">
                                                <p className="text-sm font-bold" style={{ color: isPositive ? '#059669' : '#dc2626' }}>
                                                    {margin.toFixed(1)}%
                                                </p>
                                                {isPositive ? <ArrowUpRight size={12} color="#059669" /> : <ArrowDownRight size={12} color="#dc2626" />}
                                            </div>
                                        </div>
                                        <div className="flex flex-row justify-between items-center">
                                            <p className="text-sm text-muted-foreground">Pedidos (Vol)</p>
                                            <p className="text-base font-bold">{channel.volume} un</p>
                                        </div>
                                    </div>
                                </div>
                            </Card>
                        </div>
                    )
                })}
            </div>

            {/* 2. Middle Row: Chart & Top Products */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
                
                {/* Area Chart */}
                <div className="md:col-span-2">
                    <Card className="h-full p-4 sm:p-6">
                        <div className="flex flex-col gap-6 h-full">
                            <div className="flex flex-row justify-between items-start flex-wrap">
                                <div className="flex flex-col gap-4">
                                    <h3 className="text-lg font-bold sm:text-xl">CMV vs Faturamento</h3>
                                    <div className="flex flex-row gap-6 flex-wrap">
                                        <div className="flex flex-col gap-1">
                                            <p className="text-sm text-muted-foreground">Faturamento Total</p>
                                            <div className="flex flex-row gap-2 items-center">
                                                <h2 className="break-words text-xl font-bold sm:text-2xl">{formatCurrencyWithCents(totais.faturamento)}</h2>
                                                <div className="flex flex-row gap-1 items-center bg-emerald-50 px-1.5 py-0.5 rounded">
                                                    <p className="text-sm font-bold text-emerald-600">{totais.difFat}%</p>
                                                    <ArrowUpRight size={12} className="text-emerald-600" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <p className="text-sm text-muted-foreground">Custo Total (CMV)</p>
                                            <div className="flex flex-row gap-2 items-center">
                                                <h2 className="break-words text-xl font-bold sm:text-2xl">{formatCurrencyWithCents(totais.cmv)}</h2>
                                                <div className="flex flex-row gap-1 items-center bg-red-50 px-1.5 py-0.5 rounded">
                                                    <p className="text-sm font-bold text-red-600">{totais.difCmv}%</p>
                                                    <ArrowDownRight size={12} className="text-red-600" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="h-[220px] w-full mt-auto sm:h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartData} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="colorFat" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                            </linearGradient>
                                            <linearGradient id="colorCmv" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2}/>
                                                <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(150, 150, 150, 0.15)" />
                                        <XAxis dataKey="formattedDate" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} minTickGap={30} />
                                        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(val) => `R$ ${(val / 1000).toFixed(0)}k`} dx={-10} />
                                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} formatter={(value: any) => [formatCurrencyWithCents(Number(value) || 0)]} />
                                        <Area type="monotone" dataKey="cmv" name="CMV" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorCmv)" />
                                        <Area type="monotone" dataKey="faturamento" name="Faturamento" stroke="#3b82f6" strokeWidth={2} fillOpacity={0} fill="url(#colorFat)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Top Products por Canal */}
                <div className="md:col-span-1">
                    <Card className="h-full p-4 sm:p-6">
                        <div className="flex flex-col gap-6 h-full">
                            <div className="flex flex-row justify-between items-center">
                                <h3 className="text-lg font-bold sm:text-xl">Mais Vendidos por Canal</h3>
                            </div>
                            
                            <div className="flex flex-col gap-4 overflow-y-auto flex-1 pr-1">
                                {sortedChannels.map((channel, i) => {
                                    const config = getMarketplaceConfig(channel.channel_name);
                                    const mockTopProduct = data?.top_products?.[i] || data?.top_products?.[0];
                                    const margin = channel.margin_percent;
                                    const isPositive = margin >= 0;

                                    return (
                                        <div key={channel.channel_name} className="flex flex-row justify-between items-center gap-3">
                                            <div className="flex flex-row gap-3 items-center min-w-0">
                                                <div style={{
                                                    backgroundColor: config.logoBg,
                                                    color: config.logoText,
                                                }} className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0">
                                                    {config.initials}
                                                </div>
                                                <div className="flex flex-col gap-1 min-w-0">
                                                    <p className="text-base font-bold whitespace-nowrap overflow-hidden text-ellipsis">
                                                        {mockTopProduct ? mockTopProduct.product_name : 'Sem vendas'}
                                                    </p>
                                                    <p className="text-sm text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis">
                                                        {channel.channel_name}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-col gap-1 items-end shrink-0">
                                                <p className="text-base font-bold">{formatCurrencyWithCents(channel.revenue)}</p>
                                                <div className="flex flex-row gap-1 items-center">
                                                    <p className="text-sm font-bold" style={{ color: isPositive ? '#059669' : '#dc2626' }}>
                                                        {margin.toFixed(2)}%
                                                    </p>
                                                    {isPositive ? <ArrowUpRight size={10} color="#059669" /> : <ArrowDownRight size={10} color="#dc2626" />}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {/* 3. Bottom Row: Table & Produtos em Alta */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
                
                {/* Table */}
                <div className="md:col-span-2">
                    <Card className="p-4 sm:p-6">
                        <div className="flex flex-col gap-6">
                            <div className="flex flex-row justify-between items-center">
                                <h3 className="text-lg font-bold sm:text-xl">Resumo Financeiro por Canal</h3>
                                <Button variant="ghost" size="touch" className="md:h-8 md:min-h-0 md:px-3 md:py-2">
                                    <MoreHorizontal size={18}/>
                                    Opções
                                </Button>
                            </div>
                            
                            <div className="overflow-x-auto">
                                <table className="min-w-[680px] w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-border">
                                            <th className="pb-3 pr-4 font-medium text-sm text-muted-foreground">Marketplace</th>
                                            <th className="pb-3 px-4 font-medium text-sm text-muted-foreground">Faturamento</th>
                                            <th className="pb-3 px-4 font-medium text-sm text-muted-foreground">Comissão</th>
                                            <th className="pb-3 px-4 font-medium text-sm text-muted-foreground">Frete</th>
                                            <th className="pb-3 px-4 font-medium text-sm text-muted-foreground">Adsense</th>
                                            <th className="pb-3 pl-4 font-medium text-sm text-muted-foreground">Lucro Bruto</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedChannels.map((channel, i) => {
                                            const config = getMarketplaceConfig(channel.channel_name);
                                            const comissao = channel.revenue * 0.12;
                                            const frete = channel.revenue * 0.08;
                                            const adsense = channel.revenue * ((channel.acos || 5) / 100);
                                            const lucro = channel.margin_amount;
                                            
                                            return (
                                                <tr key={channel.channel_name} className={i === sortedChannels.length - 1 ? "" : "border-b border-border"}>
                                                    <td className="py-4 pr-4">
                                                        <div className="flex flex-row gap-3 items-center">
                                                            <div style={{ backgroundColor: config.logoBg, color: config.logoText }} className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0">
                                                                {config.initials}
                                                            </div>
                                                            <p className="text-base font-bold">{channel.channel_name}</p>
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-sm text-muted-foreground">
                                                        {formatCurrencyWithCents(channel.revenue)}
                                                    </td>
                                                    <td className="p-4 text-sm text-muted-foreground">
                                                        {formatCurrencyWithCents(comissao)}
                                                    </td>
                                                    <td className="p-4 text-sm text-muted-foreground">
                                                        {formatCurrencyWithCents(frete)}
                                                    </td>
                                                    <td className="p-4 text-sm text-muted-foreground">
                                                        {formatCurrencyWithCents(adsense)}
                                                    </td>
                                                    <td className="py-4 pl-4">
                                                        <p className="text-base font-bold">{formatCurrencyWithCents(lucro)}</p>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                        {sortedChannels.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                                                    Nenhum dado encontrado.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Produtos em Alta */}
                <div className="md:col-span-1">
                    <Card className="p-6">
                        <div className="flex flex-col gap-6">
                            <div className="flex flex-row justify-between items-center">
                                <h3 className="text-xl font-bold">Produtos em alta</h3>
                                <Button variant="ghost" size="sm">
                                    <MoreHorizontal size={18}/>
                                    Opções
                                </Button>
                            </div>

                            <div className="flex flex-col gap-4">
                                {data?.top_products?.slice(0, 3).map((product, idx) => (
                                    <div key={idx} className="border border-border rounded-xl p-4">
                                        <div className="flex flex-col gap-4">
                                            <div className="flex flex-row justify-between items-start gap-2">
                                                <div className="flex flex-row gap-3 items-center min-w-0">
                                                    <div className="bg-slate-100 w-10 h-10 rounded-full flex items-center justify-center shrink-0">
                                                        <ShoppingBag size={18} className="text-slate-500" />
                                                    </div>
                                                    <div className="flex flex-col gap-1 min-w-0">
                                                        <p className="text-base font-bold whitespace-nowrap overflow-hidden text-ellipsis">
                                                            {product.product_name}
                                                        </p>
                                                        <p className="text-sm text-muted-foreground">
                                                            {formatCurrencyWithCents(product.total_revenue)}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex flex-col gap-1 items-end shrink-0">
                                                    <div className="flex flex-row gap-1 items-center">
                                                        <p className="text-sm font-bold text-emerald-600">
                                                            {product.margin_percent.toFixed(2)}%
                                                        </p>
                                                        <ArrowUpRight size={10} className="text-emerald-600" />
                                                    </div>
                                                    <p className="text-sm font-bold text-emerald-600">
                                                        + {formatCurrencyWithCents(product.total_revenue * 0.1)}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(!data?.top_products || data.top_products.length === 0) && (
                                    <div className="flex items-center justify-center p-4">
                                        <p className="text-sm text-muted-foreground">Nenhum produto em alta.</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>
                </div>

            </div>
        </div>
    );
}
