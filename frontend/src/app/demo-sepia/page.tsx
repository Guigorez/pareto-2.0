'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
    TrendingUp,
    ShoppingBag,
    DollarSign,
    Percent,
    Calendar as CalendarIcon,
    ArrowUpRight,
    ArrowDownRight,
    FolderUp,
    Coffee,
    ArrowLeft,
    Sparkles,
    CheckCircle2
} from 'lucide-react'
import {
    ResponsiveContainer,
    LineChart,
    Line,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid
} from 'recharts'

export default function DemoSepiaPage() {
    const [viewChannel, setViewChannel] = useState<'faturamento' | 'pedidos'>('faturamento')

    // Mock KPI Data
    const kpis = {
        total_revenue: 842390.50,
        total_orders: 4812,
        avg_ticket: 175.06,
        margin_percent: 28.4
    }

    // Mock Chart Series (30 days)
    const chartSeries = [
        { date: "01 Ago", revenue: 22400, orders: 130 },
        { date: "05 Ago", revenue: 28900, orders: 165 },
        { date: "10 Ago", revenue: 35400, orders: 205 },
        { date: "15 Ago", revenue: 31200, orders: 180 },
        { date: "20 Ago", revenue: 42800, orders: 245 },
        { date: "25 Ago", revenue: 39500, orders: 220 },
        { date: "30 Ago", revenue: 48600, orders: 280 },
    ]

    // Mock Channels
    const channels = [
        { name: "Mercado Livre", revenue: 395000, orders: 2250, share: 47, color: "#9a3412" }, // Terracotta
        { name: "Shopee", revenue: 244000, orders: 1520, share: 29, color: "#b45309" },       // Amber
        { name: "Site Próprio (Shopify)", revenue: 135000, orders: 710, share: 16, color: "#57534e" }, // Stone Dark
        { name: "Amazon Brasil", revenue: 68390, orders: 332, share: 8, color: "#a8a29e" }     // Stone Light
    ]

    // Mock Top Products
    const products = [
        { sku: "KIT-CAF-01", name: "Conjunto Xícaras Cerâmica Artesanal 6un", revenue: 124500, items: 680, margin: 34.2 },
        { sku: "MOED-EL-09", name: "Moedor de Café Cônico em Inox Pro", revenue: 98400, items: 310, margin: 41.5 },
        { sku: "PREN-FR-02", name: "Prensa Francesa Vidro Borossilicato 1L", revenue: 76800, items: 490, margin: 29.8 },
        { sku: "CHAL-GOS-04", name: "Chaleira Bico de Ganso com Termômetro", revenue: 64200, items: 280, margin: 38.0 },
        { sku: "BAL-DIG-01", name: "Balança de Alta Precisão com Timer Integrado", revenue: 52100, items: 350, margin: 26.5 },
    ]

    // Mock Locations
    const locations = [
        { name: "São Paulo, SP", revenue: 345000, share: 41 },
        { name: "Rio de Janeiro, RJ", revenue: 168000, share: 20 },
        { name: "Belo Horizonte, MG", revenue: 118000, share: 14 },
        { name: "Curitiba, PR", revenue: 84000, share: 10 },
        { name: "Porto Alegre, RS", revenue: 62000, share: 7 },
    ]

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val)
    }

    const CustomTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-[#fdfcf9] border border-[#e6e0d2] text-[#262320] rounded-lg p-3 shadow-md text-xs font-sans">
                    <p className="text-[#787168] text-[11px] font-mono mb-1">{label}</p>
                    <p className="font-bold text-[#9a3412] text-sm">
                        Faturamento: {formatCurrency(payload[0].value)}
                    </p>
                    <p className="text-[#787168] mt-0.5">
                        Pedidos: {payload[1]?.value} un.
                    </p>
                </div>
            )
        }
        return null
    }

    return (
        <div className="min-h-screen bg-[#f5f2ea] text-[#262320] font-sans antialiased p-6 sm:p-8">
            <div className="max-w-7xl mx-auto space-y-6">

                {/* Banner de Demonstração */}
                <div className="flex items-center justify-between bg-[#fdfcf9] border border-[#e6e0d2] rounded-2xl p-4 shadow-xs flex-wrap gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#f0ebd9] flex items-center justify-center text-[#9a3412]">
                            <Coffee className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="font-bold text-base tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                    Demonstração: Tema Warm / Sépia
                                </h1>
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-[#eaddc7] text-[#7c2d12] px-2 py-0.5 rounded-full">
                                    <Sparkles className="w-3 h-3" /> Editorial
                                </span>
                            </div>
                            <p className="text-xs text-[#787168]">
                                Fundo areia/marfim com alto conforto ocular, cartões linho e tipografia estilo revista financeira.
                            </p>
                        </div>
                    </div>

                    <Link
                        href="/vendas"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e6e0d2] bg-white hover:bg-[#fbf9f4] text-xs font-semibold text-[#262320] transition-colors shadow-2xs"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Voltar para Vendas
                    </Link>
                </div>

                {/* Header & Date Controls */}
                <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                            Painel de Desempenho Executivo
                        </h2>
                        <p className="text-xs text-[#787168] mt-0.5">
                            Visão consolidada de vendas, margem e distribuição de canais.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <button className="h-8 gap-2 px-3 text-xs font-medium bg-[#fdfcf9] border border-[#e6e0d2] shadow-2xs rounded-lg text-[#262320] hover:bg-[#f7f4ec] flex items-center">
                            <CalendarIcon className="w-3.5 h-3.5 text-[#9a3412]" />
                            <span>01 Ago 2026 - 31 Ago 2026</span>
                        </button>
                        <button className="h-8 gap-1.5 px-3 text-xs font-medium bg-[#9a3412] text-white hover:bg-[#832c0f] shadow-2xs rounded-lg flex items-center transition-colors">
                            <FolderUp className="w-3.5 h-3.5" />
                            <span>Exportar Relatório</span>
                        </button>
                    </div>
                </div>

                {/* 4 Cards de Métricas Principais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Card 1 */}
                    <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-4 py-2.5 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between">
                            <span className="text-xs font-medium text-[#787168]">Faturamento Total</span>
                            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/60">
                                <ArrowUpRight className="w-3 h-3" /> +18.4%
                            </span>
                        </div>
                        <div className="p-4">
                            <span className="text-2xl font-bold tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                {formatCurrency(kpis.total_revenue)}
                            </span>
                            <p className="text-[11px] text-[#787168] mt-1 font-mono">Meta mensal: 105.3%</p>
                        </div>
                    </div>

                    {/* Card 2 */}
                    <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-4 py-2.5 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between">
                            <span className="text-xs font-medium text-[#787168]">Pedidos Consolidados</span>
                            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/60">
                                <ArrowUpRight className="w-3 h-3" /> +12.1%
                            </span>
                        </div>
                        <div className="p-4">
                            <span className="text-2xl font-bold tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                {kpis.total_orders.toLocaleString('pt-BR')} <span className="text-sm font-normal text-[#787168]">ped.</span>
                            </span>
                            <p className="text-[11px] text-[#787168] mt-1 font-mono">Média: 160 ped./dia</p>
                        </div>
                    </div>

                    {/* Card 3 */}
                    <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-4 py-2.5 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between">
                            <span className="text-xs font-medium text-[#787168]">Ticket Médio</span>
                            <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/60">
                                <ArrowUpRight className="w-3 h-3" /> +5.6%
                            </span>
                        </div>
                        <div className="p-4">
                            <span className="text-2xl font-bold tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                R$ {kpis.avg_ticket.toFixed(2)}
                            </span>
                            <p className="text-[11px] text-[#787168] mt-1 font-mono">Por pedido pago</p>
                        </div>
                    </div>

                    {/* Card 4 */}
                    <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-4 py-2.5 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between">
                            <span className="text-xs font-medium text-[#787168]">Margem Líquida</span>
                            <span className="inline-flex items-center text-[10px] font-bold text-[#9a3412] bg-[#faebe6] px-1.5 py-0.5 rounded-md border border-[#f4c8ba]">
                                Excelente
                            </span>
                        </div>
                        <div className="p-4">
                            <span className="text-2xl font-bold tracking-tight text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                {kpis.margin_percent}%
                            </span>
                            <p className="text-[11px] text-[#787168] mt-1 font-mono">Lucro líq: R$ 239.238</p>
                        </div>
                    </div>
                </div>

                {/* Gráfico Principal: Tendência e Faturamento */}
                <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                    <div className="px-6 py-4 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between gap-4 flex-wrap">
                        <div>
                            <span className="text-xs font-semibold text-[#787168] uppercase tracking-wider">Curva de Faturamento & Volume</span>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xl font-bold text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                    Evolução Diária
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-medium">
                            <div className="flex items-center gap-1.5 text-[#262320]">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#9a3412]" />
                                Faturamento (BRL)
                            </div>
                            <div className="flex items-center gap-1.5 text-[#787168]">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#b45309]" />
                                Volume de Pedidos
                            </div>
                        </div>
                    </div>

                    <div className="p-6">
                        <div className="h-[240px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartSeries} margin={{ top: 10, left: 0, right: 0, bottom: 0 }}>
                                    <CartesianGrid vertical={false} stroke="#e6e0d2" strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="date"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#787168', fontSize: 11, fontFamily: 'monospace' }}
                                        dy={8}
                                    />
                                    <YAxis
                                        yAxisId="revenue"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fill: '#787168', fontSize: 11, fontFamily: 'monospace' }}
                                        tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`}
                                        dx={-8}
                                    />
                                    <YAxis yAxisId="orders" orientation="right" hide />
                                    <Tooltip content={<CustomTooltip />} />
                                    <Line
                                        yAxisId="revenue"
                                        type="monotone"
                                        dataKey="revenue"
                                        stroke="#9a3412"
                                        strokeWidth={2.5}
                                        dot={{ fill: '#9a3412', r: 3 }}
                                        activeDot={{ r: 5 }}
                                    />
                                    <Line
                                        yAxisId="orders"
                                        type="monotone"
                                        dataKey="orders"
                                        stroke="#b45309"
                                        strokeWidth={2}
                                        strokeDasharray="4 4"
                                        dot={false}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Grid Inferior: Tabela de Produtos + Canais e Regiões */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                    {/* Tabela de Produtos (8 cols) */}
                    <div className="lg:col-span-8 bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs">
                        <div className="px-6 py-4 bg-[#f9f6ef] border-b border-[#e6e0d2] flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#262320]" style={{ fontFamily: 'Georgia, serif' }}>
                                Top 5 Produtos Mais Rentáveis
                            </h3>
                            <span className="text-xs text-[#787168]">Atualizado há 10 min</span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="border-b border-[#e6e0d2] bg-[#faf7f0] text-[#787168] font-semibold">
                                        <th className="px-5 py-3">Produto / SKU</th>
                                        <th className="px-5 py-3 text-right">Faturamento</th>
                                        <th className="px-5 py-3 text-right">Vendas</th>
                                        <th className="px-5 py-3 text-right">Margem</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#e6e0d2]">
                                    {products.map((p) => (
                                        <tr key={p.sku} className="hover:bg-[#f8f5ed] transition-colors">
                                            <td className="px-5 py-3.5">
                                                <div className="font-medium text-[#262320]">{p.name}</div>
                                                <div className="text-[10px] font-mono text-[#787168]">{p.sku}</div>
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-bold text-[#262320] font-mono">
                                                {formatCurrency(p.revenue)}
                                            </td>
                                            <td className="px-5 py-3.5 text-right text-[#787168]">
                                                {p.items} un.
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <span className="inline-block px-2 py-0.5 rounded-md font-semibold text-[11px] bg-[#f0ebd9] text-[#7c2d12]">
                                                    {p.margin}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Canais e Localização (4 cols) */}
                    <div className="lg:col-span-4 space-y-6">
                        {/* Canais */}
                        <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs p-5">
                            <h3 className="text-sm font-bold text-[#262320] mb-4" style={{ fontFamily: 'Georgia, serif' }}>
                                Distribuição por Canais
                            </h3>

                            {/* Barra Segmentada */}
                            <div className="w-full h-2.5 bg-[#eaddc7] rounded-full overflow-hidden flex mb-4">
                                {channels.map((c) => (
                                    <div
                                        key={c.name}
                                        style={{ width: `${c.share}%`, backgroundColor: c.color }}
                                        className="h-full"
                                        title={`${c.name}: ${c.share}%`}
                                    />
                                ))}
                            </div>

                            <div className="space-y-2.5">
                                {channels.map((c) => (
                                    <div key={c.name} className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                                            <span className="font-medium text-[#262320]">{c.name}</span>
                                        </div>
                                        <span className="font-bold text-[#262320] font-mono">{c.share}%</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Localização */}
                        <div className="bg-[#fdfcf9] border border-[#e6e0d2] rounded-xl overflow-hidden shadow-xs p-5">
                            <h3 className="text-sm font-bold text-[#262320] mb-3" style={{ fontFamily: 'Georgia, serif' }}>
                                Principais Estados
                            </h3>
                            <div className="space-y-3">
                                {locations.map((loc) => (
                                    <div key={loc.name} className="space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-medium text-[#262320]">{loc.name}</span>
                                            <span className="font-bold text-[#9a3412] tabular-nums">{formatCurrency(loc.revenue)}</span>
                                        </div>
                                        <div className="w-full h-1.5 bg-[#eaddc7] rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-[#9a3412] rounded-full"
                                                style={{ width: `${loc.share * 2}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                </div>

            </div>
        </div>
    )
}
