'use client'

import { useState, useMemo, useEffect } from "react"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useFinancialConfigs } from "@/hooks/use-app-config"
import {
    Check,

    AlertTriangle,
    TrendingUp,
    TrendingDown,
    DollarSign,
    Calculator,
    LineChart,
    ShoppingCart,
    Info,
    ArrowUpRight,
    Search,
    Store,
    ShoppingBag
} from "lucide-react"
import { cn } from "@/lib/utils"

interface GoalPriceSimulatorProps {
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    productName: string
    weekNumber: number
    volumeGoal: number
    currentPrice: number
    onSave: (newPrice: number) => void
}

export function GoalPriceSimulator({
    isOpen,
    onOpenChange,
    productName,
    weekNumber,
    volumeGoal,
    currentPrice,
    onSave
}: GoalPriceSimulatorProps) {
    const [price, setPrice] = useState(currentPrice)
    const configs = useFinancialConfigs()

    // Reset price when opening

    useEffect(() => {
        setPrice(currentPrice)
    }, [currentPrice, isOpen])

    // --- Mock Data: Context (Left Column) ---
    const contextData = {
        sku: "103943",
        stock: 450,
        coverage: 45,
        lastMonthSales: 42,
        lastMonthPrice: 98.50,
        competitorPrice: 89.90, // Lowest Found
        trend: "Alta",
        trendDesc: "Sazonalidade favorável"
    }

    // --- DRE Logic (Right Column) ---
    const financial = useMemo(() => {
        const cmv = 139.20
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
        const totalRevenue = price * volumeGoal

        return {
            cmv, taxVal, commissionVal, freightVal, logisticsVal, adsVal, totalCost, profit, marginPct, totalRevenue
        }
    }, [price, volumeGoal, configs])

    const handleSave = () => {
        onSave(price)
        onOpenChange(false)
    }

    const isProfitable = financial.profit > 0
    const isPriceTooHigh = price > (contextData.competitorPrice * 1.20)

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            {/* 1. Container Principal Compacto (max-w-3xl) */}
            <DialogContent className="sm:max-w-3xl p-0 overflow-hidden border-none shadow-2xl">

                <div className="grid grid-cols-12 h-full items-stretch">

                    {/* --- 3. COLUNA ESQUERDA (CONTEXTO) REFINADA --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50/80 border-r border-slate-200 p-5 flex flex-col gap-5">

                        {/* Identity */}
                        <div className="flex gap-3 items-start">
                            <div className="w-12 h-12 bg-white border rounded-lg flex items-center justify-center shadow-sm shrink-0">
                                <ShoppingCart className="w-6 h-6 text-slate-300" />
                            </div>
                            <div className="space-y-0.5">
                                <h3 className="font-bold text-slate-900 leading-tight text-base">{productName}</h3>
                                <p className="text-[10px] text-muted-foreground uppercase font-medium tracking-tighter">SKU: {contextData.sku}</p>
                                <Badge variant="secondary" className="bg-slate-200 text-[10px] py-0 h-5 text-slate-700 hover:bg-slate-200 mt-1">
                                    Estoque: {contextData.stock} un
                                </Badge>
                            </div>
                        </div>

                        <Separator className="bg-slate-200" />

                        {/* Retrovisor Cards compactos */}
                        <div className="space-y-3">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <LineChart className="w-3 h-3" />
                                Mês Anterior
                            </h4>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                                    <p className="text-[9px] text-muted-foreground uppercase font-semibold">Volume</p>
                                    <div className="flex items-center gap-1 mt-0.5">
                                        <p className="font-bold text-lg text-slate-800">{contextData.lastMonthSales}</p>
                                        <ArrowUpRight className="w-3 h-3 text-emerald-500" />
                                    </div>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                                    <p className="text-[9px] text-muted-foreground uppercase font-semibold">Preço Médio</p>
                                    <p className="font-bold text-lg text-slate-800 mt-0.5">
                                        <span className="text-[10px] align-top text-slate-400 mr-0.5 font-medium">R$</span>
                                        {contextData.lastMonthPrice.toFixed(2)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Market Intel compacto */}
                        <div className="space-y-3">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Search className="w-3 h-3" />
                                Mercado & IA
                            </h4>

                            <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm flex justify-between items-center group hover:border-blue-100 transition-colors">
                                <div>
                                    <p className="text-[9px] text-muted-foreground uppercase font-semibold mb-0.5">Menor Concorr.</p>
                                    <p className="font-bold text-slate-800 text-base">R$ {contextData.competitorPrice.toFixed(2)}</p>
                                </div>
                                {isPriceTooHigh && <Badge variant="destructive" className="h-4 text-[9px] px-1 animate-pulse">ALTO</Badge>}
                            </div>

                            <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-3 rounded-lg border border-indigo-100 flex items-center gap-3">
                                <TrendingUp className="w-4 h-4 text-purple-600 shrink-0" />
                                <div>
                                    <p className="text-[11px] font-bold text-indigo-900 leading-none">Tendência: {contextData.trend}</p>
                                    <p className="text-[9px] text-indigo-700/80 mt-1 uppercase font-semibold tracking-tighter truncate">{contextData.trendDesc}</p>
                                </div>
                            </div>
                        </div>

                        {/* Marketplace Suggestions - Anchored to bottom (mt-auto) */}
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

                        {isPriceTooHigh && (
                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-[10px] text-amber-800 flex items-start gap-2 shadow-sm">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                                <p className="leading-snug"><strong>Atenção:</strong> Sua oferta está 20% acima da concorrência direta.</p>
                            </div>
                        )}

                    </div>

                    {/* --- 4. COLUNA DIREITA (SIMULADOR) REFINADA --- */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white">

                        {/* Header Compacto (py-3) */}
                        <div className={cn(
                            "px-5 py-3 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white border-slate-100" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <DialogTitle className="text-base font-bold text-slate-900 leading-none">
                                    Simulador DRE
                                </DialogTitle>
                                <DialogDescription className="sr-only">
                                    Simulador de demonstrativo de resultados e margem para precificação.
                                </DialogDescription>
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    Estratégia comercial: Semana {weekNumber}
                                    <span className="mx-1">•</span>
                                    <span className="font-medium text-slate-500">Volume fixo: {volumeGoal} un</span>
                                </p>
                            </div>
                            <div className={cn(
                                "flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-black tracking-tight transition-colors shadow-sm",
                                isProfitable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
                            )}>
                                {isProfitable ? "LUCRO" : "PREJUÍZO"}
                            </div>
                        </div>

                        <div className="p-5 flex-1 space-y-5">

                            {/* Input de Preço Compacto */}
                            <div className="flex items-end gap-5 bg-slate-50/50 p-3 rounded-xl border border-slate-100 shadow-inner">
                                <div className="flex-1 space-y-1">
                                    <Label className="text-[9px] text-muted-foreground uppercase font-bold tracking-wider">Preço Sugerido</Label>
                                    <div className="relative group">
                                        <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm group-focus-within:text-emerald-500 transition-colors">R$</span>
                                        <Input
                                            type="number"
                                            className="pl-9 h-10 text-xl font-bold text-slate-900 border-slate-200 focus-visible:ring-emerald-500 bg-white transition-all shadow-sm"
                                            value={price}
                                            onChange={(e) => setPrice(Number(e.target.value))}
                                            step="0.10"
                                        />
                                    </div>
                                </div>

                                <div className="text-right pb-0.5">
                                    <p className="text-[9px] text-muted-foreground uppercase font-bold mb-0.5">Margem</p>
                                    <div className={cn(
                                        "text-2xl font-black tracking-tighter tabular-nums drop-shadow-sm",
                                        isProfitable ? "text-emerald-500" : "text-red-500"
                                    )}>
                                        {financial.marginPct.toFixed(1)}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista Compacta */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-xs pb-1 border-b border-dashed border-slate-200">
                                    <span className="text-slate-500 font-medium">Receita Bruta</span>
                                    <span className="font-bold text-slate-900">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price)}</span>
                                </div>

                                <div className="space-y-1.5 pl-3 border-l-2 border-slate-100">
                                    {[
                                        { label: `(-) Comissão (${(configs.commission_percent * 100).toFixed(1)}%)`, value: financial.commissionVal },
                                        { label: `(-) Frete (${(configs.freight_percent * 100).toFixed(1)}%)`, value: financial.freightVal },
                                        { label: "(-) Logística (R$)", value: financial.logisticsVal },
                                        { label: `(-) Impostos (${(configs.tax_percent * 100).toFixed(2)}%)`, value: financial.taxVal },
                                        { label: "(-) CMV (Custo Produto)", value: financial.cmv },
                                        { label: `(-) ADS (${(configs.ads_percent * 100).toFixed(1)}%)`, value: financial.adsVal },
                                    ].map((item, idx) => (

                                        <div key={idx} className="flex justify-between text-[11px] group">
                                            <span className="text-slate-500 group-hover:text-slate-700 transition-colors">{item.label}</span>
                                            <span className="text-red-500 font-medium tabular-nums group-hover:bg-red-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Resultado Final Compacto */}
                                <div className="mt-4 p-3 bg-slate-900 rounded-lg text-white shadow-xl shadow-slate-900/10 flex justify-between items-center group transition-all hover:bg-black">
                                    <div className="space-y-0.5">
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Resultado Líquido</span>
                                        <p className="text-[10px] text-slate-300 opacity-80 leading-none">Lucro por unidade</p>
                                    </div>
                                    <div className={cn(
                                        "text-xl font-black tabular-nums drop-shadow-md",
                                        isProfitable ? "text-emerald-400" : "text-red-400"
                                    )}>
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.profit)}
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Footer Compacto */}
                        <DialogFooter className="p-4 border-t bg-slate-50/80 backdrop-blur-sm mt-auto">
                            <Button variant="ghost" onClick={() => onOpenChange(false)} className="mr-auto h-8 text-[10px] font-bold text-slate-500 hover:text-slate-900 uppercase tracking-widest">
                                Cancelar
                            </Button>

                            <div className="flex items-center gap-4">
                                <div className="text-right hidden sm:block">
                                    <p className="text-[9px] text-slate-400 uppercase font-black tracking-widest leading-none">Faturamento ({volumeGoal} un)</p>
                                    <p className="text-sm font-black text-slate-700 tabular-nums leading-none mt-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</p>
                                </div>
                                <Button onClick={handleSave} size="sm" className={cn(
                                    "px-6 h-9 font-bold shadow-lg transition-all active:scale-95 text-xs",
                                    isProfitable ? "bg-slate-900 hover:bg-black text-white" : "bg-red-600 hover:bg-red-700 text-white"
                                )}>
                                    Salvar Preço
                                </Button>
                            </div>
                        </DialogFooter>

                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
