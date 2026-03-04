'use client'

import { useState, useMemo } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useFinancialConfigs } from "@/hooks/use-app-config"
import {
    AlertTriangle,
    TrendingUp,
    LineChart,
    ShoppingCart,
    ArrowUpRight,
    Search,
    Store,
    ShoppingBag,
    Calculator
} from "lucide-react"
import { cn } from "@/lib/utils"

export default function SimulatorPage() {
    const [price, setPrice] = useState(100.00)
    const [volume, setVolume] = useState(100)
    const [cmv, setCmv] = useState(45.00)
    const [productName, setProductName] = useState("Produto Genérico")

    const configs = useFinancialConfigs()

    // --- Mock Data: Context (Left Column) ---
    // In a generic simulator, these could also be editable, but we'll leave them as placeholders for the clone
    const contextData = {
        sku: "SIM-001",
        stock: 500,
        lastMonthSales: 150,
        lastMonthPrice: 95.00,
        competitorPrice: 89.90, // Lowest Found
        trend: "Estável",
        trendDesc: "Demanda constante"
    }

    // --- DRE Logic (Right Column) ---
    const financial = useMemo(() => {
        const taxPct = configs.tax_percent
        const commissionPct = configs.commission_percent
        const freightPct = configs.freight_percent
        const logisticsVal = configs.logistics_unit
        const adsPct = configs.ads_percent

        const taxVal = price * taxPct
        const commissionVal = price * commissionPct
        const freightVal = price * freightPct
        const adsVal = price * adsPct

        const totalCost = cmv + taxVal + commissionVal + freightVal + logisticsVal + adsVal
        const profit = price - totalCost
        const marginPct = price > 0 ? (profit / price) * 100 : 0
        const totalRevenue = price * volume

        return {
            taxVal, commissionVal, freightVal, logisticsVal, adsVal, totalCost, profit, marginPct, totalRevenue
        }
    }, [price, volume, cmv, configs])

    const isProfitable = financial.profit > 0
    const isPriceTooHigh = price > (contextData.competitorPrice * 1.20)

    return (
        <div className="max-w-6xl mx-auto py-8 px-4 space-y-6">
            <div className="flex items-center gap-3 mb-8">
                <div className="h-12 w-12 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20 text-white">
                    <Calculator className="w-6 h-6" />
                </div>
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Simulador de Metas & DRE
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Faça simulações independentes de margem, preço e volume.
                    </p>
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                <div className="grid grid-cols-12 items-stretch">

                    {/* --- LEFT COLUMN (CONTEXT & INPUTS) --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50/80 border-r border-slate-200 p-6 lg:p-8 flex flex-col gap-6">

                        <div>
                            <Label className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-2 block">Parâmetros da Simulação</Label>
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label>Nome do Produto / Cenário</Label>
                                    <Input
                                        value={productName}
                                        onChange={(e) => setProductName(e.target.value)}
                                        className="bg-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Volume Estimado (un)</Label>
                                        <Input
                                            type="number"
                                            value={volume}
                                            onChange={(e) => setVolume(Number(e.target.value))}
                                            className="bg-white"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Custo do Produto (CMV)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500">R$</span>
                                            <Input
                                                type="number"
                                                step="0.10"
                                                value={cmv}
                                                onChange={(e) => setCmv(Number(e.target.value))}
                                                className="pl-9 bg-white"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <Separator className="bg-slate-200" />

                        {/* Market Intel compacto */}
                        <div className="space-y-3">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Search className="w-3 h-3" />
                                Inteligência Artificial
                            </h4>

                            <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm flex justify-between items-center group hover:border-blue-100 transition-colors">
                                <div>
                                    <p className="text-[9px] text-muted-foreground uppercase font-semibold mb-0.5">Menor Concorr.</p>
                                    <p className="font-bold text-slate-800 text-base">R$ {contextData.competitorPrice.toFixed(2)}</p>
                                </div>
                                {isPriceTooHigh && <Badge variant="destructive" className="h-4 text-[9px] px-1 animate-pulse">ALTO</Badge>}
                            </div>
                        </div>

                        {/* Marketplace Suggestions */}
                        <div className="space-y-3 mt-auto">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Store className="w-3 h-3" />
                                Sugestão Marketplaces
                            </h4>
                            <div className="bg-white rounded-lg border border-slate-100 shadow-sm overflow-hidden">
                                {[
                                    { name: 'Shopee', multiplier: 1.18, icon: ShoppingBag, color: 'text-orange-500' },
                                    { name: 'Mercado Livre', multiplier: 1.16, icon: ShoppingCart, color: 'text-yellow-500' },
                                    { name: 'Amazon', multiplier: 1.12, icon: Store, color: 'text-slate-700' },
                                ].map((mkt, idx) => (
                                    <div key={idx} className="flex justify-between items-center p-3 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors text-[11px]">
                                        <div className="flex items-center gap-2">
                                            <mkt.icon className={cn("w-3 h-3", mkt.color)} />
                                            <span className="font-bold text-slate-700 uppercase tracking-tight">{mkt.name}</span>
                                            <span className="text-[9px] text-muted-foreground bg-slate-100 px-1 rounded">+{Math.round((mkt.multiplier - 1) * 100)}%</span>
                                        </div>
                                        <span className="font-bold text-slate-900 tabular-nums">
                                            R$ {(price * mkt.multiplier).toFixed(2)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>

                    {/* --- RIGHT COLUMN (DRE SIMULATOR) --- */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white">

                        {/* Header Compacto */}
                        <div className={cn(
                            "px-6 lg:px-8 py-4 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white border-slate-100" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 leading-none">
                                    Simulador DRE Unitário
                                </h3>
                                <p className="text-xs text-muted-foreground mt-1.5">
                                    Simulando: <span className="font-medium text-slate-700">{productName}</span>
                                    <span className="mx-2">•</span>
                                    Volume projetado: <span className="font-medium text-slate-700">{volume} un</span>
                                </p>
                            </div>
                            <div className={cn(
                                "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black tracking-tight transition-colors shadow-sm",
                                isProfitable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
                            )}>
                                {isProfitable ? "LUCRO" : "PREJUÍZO"}
                            </div>
                        </div>

                        <div className="p-6 lg:p-8 flex-1 space-y-8">

                            {/* Input de Preço */}
                            <div className="flex items-end gap-6 bg-slate-50/50 p-5 rounded-xl border border-slate-100 shadow-inner">
                                <div className="flex-1 space-y-1.5">
                                    <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Qual Preço você quer praticar?</Label>
                                    <div className="relative group">
                                        <span className="absolute left-4 top-3 text-slate-400 font-bold text-lg group-focus-within:text-blue-600 transition-colors">R$</span>
                                        <Input
                                            type="number"
                                            className="pl-12 h-14 text-3xl font-black text-blue-600 border-slate-200 focus-visible:ring-blue-500 bg-white transition-all shadow-sm"
                                            value={price}
                                            onChange={(e) => setPrice(Number(e.target.value))}
                                            step="0.10"
                                        />
                                    </div>
                                </div>
                                <div className="text-right pb-1">
                                    <p className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Margem Líquida</p>
                                    <div className={cn(
                                        "text-4xl font-black tracking-tighter tabular-nums drop-shadow-sm",
                                        isProfitable ? "text-emerald-500" : "text-red-500"
                                    )}>
                                        {financial.marginPct.toFixed(1)}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-sm pb-2 border-b border-dashed border-slate-200">
                                    <span className="text-slate-500 font-medium">Receita Bruta (Preço Cheio)</span>
                                    <span className="font-bold text-slate-900">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price)}</span>
                                </div>

                                <div className="space-y-2.5 pl-4 border-l-2 border-slate-100 text-sm">
                                    {[
                                        { label: `(-) Comissão (${((configs.commission_percent || 0) * 100).toFixed(1)}%)`, value: financial.commissionVal },
                                        { label: `(-) Frete (${((configs.freight_percent || 0) * 100).toFixed(1)}%)`, value: financial.freightVal },
                                        { label: "(-) Logística (R$)", value: financial.logisticsVal },
                                        { label: `(-) Impostos (${((configs.tax_percent || 0) * 100).toFixed(2)}%)`, value: financial.taxVal },
                                        { label: "(-) CMV (Custo Produto)", value: cmv },
                                        { label: `(-) ADS (${((configs.ads_percent || 0) * 100).toFixed(1)}%)`, value: financial.adsVal },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex justify-between group">
                                            <span className="text-slate-500 group-hover:text-slate-900 transition-colors">{item.label}</span>
                                            <span className="text-red-500 font-medium tabular-nums group-hover:bg-red-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Resultado Final */}
                                <div className="mt-6 p-4 bg-slate-900 rounded-xl text-white shadow-xl flex justify-between items-center group transition-all hover:bg-black">
                                    <div className="space-y-1">
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Resultado Líquido</span>
                                        <p className="text-sm text-slate-300 opacity-80 leading-none">Lucro Limpo por Unidade</p>
                                    </div>
                                    <div className={cn(
                                        "text-3xl font-black tabular-nums drop-shadow-md",
                                        isProfitable ? "text-emerald-400" : "text-red-400"
                                    )}>
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.profit)}
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Footer (Faturamento Geral) */}
                        <div className="p-6 lg:p-8 bg-slate-50/50 border-t flex justify-between items-center mt-auto">
                            <div>
                                <p className="text-xs text-slate-500 font-medium">Você simulou um faturamento total de:</p>
                                <p className="text-2xl font-black text-slate-900 mt-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</p>
                                <p className="text-[10px] text-muted-foreground mt-0.5">Vendendo {volume} unidades a R$ {price.toFixed(2)}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 font-medium text-right">Lucro Total Estimado:</p>
                                <p className={cn(
                                    "text-2xl font-black mt-1 text-right",
                                    isProfitable ? "text-emerald-600" : "text-red-600"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.profit * volume)}
                                </p>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>
    )
}
