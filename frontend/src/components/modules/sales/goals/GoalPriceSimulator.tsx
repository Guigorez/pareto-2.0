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
    AlertTriangle,
    TrendingUp,
    LineChart,
    ShoppingCart,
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
        const taxPct = configs.tax_percent / 100
        const commissionPct = configs.commission_percent / 100
        const freightPct = configs.freight_percent / 100
        const logisticsVal = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
        const adsPct = configs.ads_percent / 100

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
            <DialogContent className="sm:max-w-3xl p-0 overflow-hidden border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xl rounded-xl">

                <div className="grid grid-cols-12 h-full items-stretch">

                    {/* Coluna Esquerda (Contexto) */}
                    <div className="col-span-12 md:col-span-5 bg-zinc-50/60 dark:bg-zinc-900/40 border-r border-zinc-200/80 dark:border-zinc-800/80 p-5 flex flex-col gap-5">

                        {/* Identity */}
                        <div className="flex gap-3 items-start">
                            <div className="w-12 h-12 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center justify-center shrink-0">
                                <ShoppingCart className="w-5 h-5 text-zinc-400 dark:text-zinc-500" />
                            </div>
                            <div className="space-y-0.5 min-w-0">
                                <h3 className="font-semibold text-zinc-950 dark:text-zinc-50 leading-tight text-sm truncate">{productName}</h3>
                                <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">SKU: {contextData.sku}</p>
                                <Badge variant="zinc" size="xs" className="mt-1 font-mono">
                                    Estoque: {contextData.stock} un
                                </Badge>
                            </div>
                        </div>

                        <Separator className="bg-zinc-200/80 dark:bg-zinc-800/80" />

                        {/* Retrovisor Cards compactos */}
                        <div className="space-y-2.5">
                            <h4 className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <LineChart className="w-3.5 h-3.5" />
                                Mês anterior
                            </h4>
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="bg-white dark:bg-[#131316] p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
                                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">Volume</p>
                                    <div className="flex items-center gap-1 mt-0.5">
                                        <p className="font-mono font-semibold text-base text-zinc-950 dark:text-zinc-50 tabular-nums">{contextData.lastMonthSales}</p>
                                        <ArrowUpRight className="w-3 h-3 text-emerald-500" />
                                    </div>
                                </div>
                                <div className="bg-white dark:bg-[#131316] p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
                                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium">Preço médio</p>
                                    <p className="font-mono font-semibold text-base text-zinc-950 dark:text-zinc-50 mt-0.5 tabular-nums">
                                        <span className="text-[10px] text-zinc-400 mr-0.5 font-normal">R$</span>
                                        {contextData.lastMonthPrice.toFixed(2)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Market Intel compacto */}
                        <div className="space-y-2.5">
                            <h4 className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <Search className="w-3.5 h-3.5" />
                                Mercado & Inteligência
                            </h4>

                            <div className="bg-white dark:bg-[#131316] p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 flex justify-between items-center">
                                <div>
                                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium mb-0.5">Menor concorrência</p>
                                    <p className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 text-sm tabular-nums">R$ {contextData.competitorPrice.toFixed(2)}</p>
                                </div>
                                {isPriceTooHigh && <Badge variant="danger" size="xs">Alto</Badge>}
                            </div>

                            <div className="bg-indigo-500/10 p-3 rounded-lg border border-indigo-500/20 flex items-center gap-3">
                                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 leading-none">Tendência: {contextData.trend}</p>
                                    <p className="text-[11px] text-indigo-600/80 dark:text-indigo-300/80 mt-1 truncate">{contextData.trendDesc}</p>
                                </div>
                            </div>
                        </div>

                        {/* Marketplace Suggestions */}
                        <div className="space-y-2.5 mt-auto">
                            <h4 className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                                <Store className="w-3.5 h-3.5" />
                                Sugestão por canal
                            </h4>
                            <div className="bg-white dark:bg-[#131316] rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 divide-y divide-zinc-200/70 dark:divide-zinc-800/70 overflow-hidden">
                                {[
                                    { name: 'Shopee', multiplier: 1.18, icon: ShoppingBag, color: 'text-orange-500' },
                                    { name: 'Mercado Livre', multiplier: 1.16, icon: ShoppingCart, color: 'text-amber-500' },
                                    { name: 'Amazon', multiplier: 1.12, icon: Store, color: 'text-zinc-600 dark:text-zinc-300' },
                                ].map((mkt, idx) => (
                                    <div key={idx} className="flex justify-between items-center px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors text-xs">
                                        <div className="flex items-center gap-2">
                                            <mkt.icon className={cn("w-3.5 h-3.5", mkt.color)} />
                                            <span className="font-medium text-zinc-700 dark:text-zinc-300">{mkt.name}</span>
                                        </div>
                                        <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">
                                            R$ {(price * mkt.multiplier).toFixed(2)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {isPriceTooHigh && (
                            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-2">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                                <p className="leading-snug"><strong>Atenção:</strong> Sua oferta está 20% acima da concorrência direta.</p>
                            </div>
                        )}

                    </div>

                    {/* Coluna Direita (Simulador) */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white dark:bg-[#131316]">

                        {/* Header Compacto */}
                        <div className={cn(
                            "px-5 py-3.5 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 transition-colors duration-300",
                            isProfitable ? "bg-zinc-50/40 dark:bg-zinc-900/20" : "bg-rose-500/5"
                        )}>
                            <div>
                                <DialogTitle className="text-base font-semibold text-zinc-950 dark:text-zinc-50 leading-none">
                                    Simulador DRE
                                </DialogTitle>
                                <DialogDescription className="sr-only">
                                    Simulador de demonstrativo de resultados e margem para precificação.
                                </DialogDescription>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                                    Estratégia comercial: Semana {weekNumber}
                                    <span className="mx-1.5">•</span>
                                    <span className="font-mono">Volume fixo: {volumeGoal} un</span>
                                </p>
                            </div>
                            <Badge variant={isProfitable ? "success" : "danger"} size="xs">
                                {isProfitable ? "Lucro" : "Prejuízo"}
                            </Badge>
                        </div>

                        <div className="p-5 flex-1 space-y-5">

                            {/* Input de Preço Compacto */}
                            <div className="card-surface-elevated flex items-end gap-5 bg-zinc-50/60 dark:bg-zinc-900/40 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                                <div className="flex-1 space-y-1">
                                    <Label className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">Preço sugerido</Label>
                                    <div className="relative group">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400 font-mono font-medium text-xs group-focus-within:text-primary transition-colors">R$</span>
                                        <Input
                                            type="number"
                                            className="pl-8 h-9 text-sm font-mono font-semibold text-zinc-950 dark:text-zinc-50 border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] transition-all"
                                            value={price}
                                            onChange={(e) => setPrice(Number(e.target.value))}
                                            step="0.10"
                                        />
                                    </div>
                                </div>

                                <div className="text-right pb-0.5">
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-0.5">Margem</p>
                                    <div className={cn(
                                        "text-2xl font-mono font-semibold tracking-tight tabular-nums",
                                        isProfitable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                    )}>
                                        {financial.marginPct.toFixed(1)}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista Compacta */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-xs pb-1.5 border-b border-dashed border-zinc-200/80 dark:border-zinc-800/80">
                                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">Receita bruta</span>
                                    <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price)}</span>
                                </div>

                                <div className="space-y-1.5 pl-3 border-l border-zinc-200/80 dark:border-zinc-800/80">
                                    {[
                                        { label: `(-) Comissão (${(configs.commission_percent).toFixed(1)}%)`, value: financial.commissionVal },
                                        { label: `(-) Frete (${(configs.freight_percent).toFixed(1)}%)`, value: financial.freightVal },
                                        { label: `(-) Logística (R$ ${( (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0) ).toFixed(2)} un)`, value: financial.logisticsVal },
                                        { label: `(-) Impostos (${(configs.tax_percent).toFixed(2)}%)`, value: financial.taxVal },
                                        { label: "(-) CMV (Custo Produto)", value: financial.cmv },
                                        { label: `(-) ADS (${(configs.ads_percent).toFixed(1)}%)`, value: financial.adsVal },
                                    ].map((item, idx) => (

                                        <div key={idx} className="flex justify-between text-xs">
                                            <span className="text-zinc-500 dark:text-zinc-400">{item.label}</span>
                                            <span className="font-mono text-rose-600 dark:text-rose-400 font-medium tabular-nums text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Resultado Final Compacto */}
                                <div className="card-surface-elevated mt-4 p-3.5 bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl flex justify-between items-center">
                                    <div className="space-y-0.5">
                                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Resultado líquido</span>
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-none">Lucro por unidade</p>
                                    </div>
                                    <div className={cn(
                                        "text-xl font-mono font-semibold tabular-nums",
                                        isProfitable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                    )}>
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.profit)}
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Footer Compacto */}
                        <DialogFooter className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 mt-auto">
                            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} className="mr-auto">
                                Cancelar
                            </Button>

                            <div className="flex items-center gap-4">
                                <div className="text-right hidden sm:block">
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium leading-none">Faturamento ({volumeGoal} un)</p>
                                    <p className="text-sm font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums leading-none mt-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</p>
                                </div>
                                <Button
                                    onClick={handleSave}
                                    size="sm"
                                    variant={isProfitable ? "default" : "destructive"}
                                >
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
