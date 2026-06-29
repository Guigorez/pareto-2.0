'use client'

import { useState, useMemo } from "react"
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import {
    LineChart,
    ShoppingCart,
    Store,
    Info
} from "lucide-react"
import { cn } from "@/lib/utils"
import { resolveMarketplaceCommission } from "@/lib/marketplace-rules"
import { calcMarketplacePrices, marketplaces } from "./goal-utils"

interface GoalMarginSimulatorProps {
    isOpen: boolean
    onOpenChange: (open: boolean) => void
    productName: string
    sku: string
    weekNumber: number
    volumeGoal: number
    currentMargin: number
    cost: number
    taxCredit: number
    onSave: (newMargin: number) => void
}

const marketplaces = [
    { id: 'mgl', name: 'MGL', displayName: 'Magalu', commission: 13, color: 'text-[#0086ff]', bgSelected: 'bg-[#0086ff]/10 border-[#0086ff]' },
    { id: 'amz', name: 'AMZN', displayName: 'Amazon', commission: 11, color: 'text-[#f5a623]', bgSelected: 'bg-[#f5a623]/10 border-[#f5a623]' },
    { id: 'ml',  name: 'MELI', displayName: 'Mercado Livre', commission: 16, color: 'text-[#ffe600]', bgSelected: 'bg-[#ffe600]/10 border-[#ffe600]' },
    { id: 'sho', name: 'SHOP', displayName: 'Shopee', commission: 20, color: 'text-[#ee4d2d]', bgSelected: 'bg-[#ee4d2d]/10 border-[#ee4d2d]' },
]

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function GoalMarginSimulator({
    isOpen,
    onOpenChange,
    productName,
    sku,
    weekNumber,
    volumeGoal,
    currentMargin,
    cost,
    taxCredit,
    onSave
}: GoalMarginSimulatorProps) {
    const [targetMargin, setTargetMargin] = useState(currentMargin)
    const [selectedMarketplaceId, setSelectedMarketplaceId] = useState('mgl')
    
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    // Calculate prices for all marketplaces based on target margin
    const calculatedPrices = useMemo(() => {
        if (configs.isLoading) return []
        return calcMarketplacePrices(targetMargin, cost, taxCredit, configs, marketplaceConfigs || {})
    }, [targetMargin, cost, taxCredit, configs, marketplaceConfigs])

    // Find active price and config for DRE breakdown
    const activeMarketplace = useMemo(() => {
        const found = marketplaces.find(m => m.id === selectedMarketplaceId)
        const calculated = calculatedPrices.find(cp => cp.id === selectedMarketplaceId)
        return {
            ...found,
            price: calculated?.price || 0
        }
    }, [selectedMarketplaceId, calculatedPrices])

    // Compute detailed DRE for the selected marketplace
    const financial = useMemo(() => {
        const price = activeMarketplace.price || 0
        const taxPct = (configs.tax_percent || 0) / 100
        const adsPct = (configs.ads_percent || 0) / 100
        const logistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)

        const KEY_MAP: Record<string, string> = {
            'AMZN': 'AMAZON',
            'MELI': 'ML',
            'SHOP': 'SHOPEE',
            'MGL': 'MAGALU',
        }
        
        const configKey = KEY_MAP[activeMarketplace.name || ''] || activeMarketplace.name || ''
        const mkpConfig = (marketplaceConfigs || {})[configKey] || {}
        const resolvedComm = resolveMarketplaceCommission(price, mkpConfig, activeMarketplace.commission || configs.commission_percent || 0)
        
        const taxVal = price * taxPct
        const commissionVal = resolvedComm.totalFeeAmount
        const freightRate = mkpConfig.freight ?? configs.freight_percent ?? 0
        const freightVal = price * (freightRate / 100)
        const adsVal = price * adsPct

        const totalCost = cost + taxVal + commissionVal + freightVal + logistics + adsVal - taxCredit
        const profit = price - totalCost
        const marginPct = price > 0 ? (profit / price) * 100 : 0
        
        const totalRevenue = price * volumeGoal
        const totalProfit = profit * volumeGoal

        return {
            taxVal,
            commissionVal,
            freightVal,
            logistics,
            adsVal,
            totalCost,
            profit,
            marginPct,
            totalRevenue,
            totalProfit,
            commissionRate: resolvedComm.commissionPercent,
            freightRate
        }
    }, [activeMarketplace, cost, taxCredit, volumeGoal, configs, marketplaceConfigs])

    const handleSave = () => {
        onSave(targetMargin)
        onOpenChange(false)
    }

    const isProfitable = financial.profit > 0

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-3xl p-0 overflow-hidden border-none shadow-2xl bg-white">
                <div className="grid grid-cols-12 h-full items-stretch">
                    
                    {/* --- COLUNA ESQUERDA (CONTEXTO & SELEÇÃO) --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50/80 border-r border-slate-200 p-5 flex flex-col gap-5">
                        
                        {/* Identity */}
                        <div className="flex gap-3 items-start">
                            <div className="w-12 h-12 bg-white border rounded-lg flex items-center justify-center shadow-sm shrink-0 border-slate-200">
                                <ShoppingCart className="w-6 h-6 text-slate-300" />
                            </div>
                            <div className="space-y-0.5">
                                <h3 className="font-bold text-slate-900 leading-tight text-base truncate max-w-[180px]" title={productName}>
                                    {productName}
                                </h3>
                                <p className="text-[10px] text-slate-400 uppercase font-mono tracking-tighter">SKU: {sku}</p>
                                <Badge variant="secondary" className="bg-slate-200 text-[10px] py-0 h-5 text-slate-700 hover:bg-slate-200 mt-1">
                                    Custo CMV: {fmt.format(cost)}
                                </Badge>
                            </div>
                        </div>

                        <Separator className="bg-slate-200" />

                        {/* Parâmetros do Período */}
                        <div className="space-y-2">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <LineChart className="w-3 h-3" />
                                Detalhes Período
                            </h4>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                                    <p className="text-[9px] text-slate-400 uppercase font-semibold">Período</p>
                                    <p className="font-bold text-base text-slate-800 mt-0.5">P{weekNumber}</p>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                                    <p className="text-[9px] text-slate-400 uppercase font-semibold">Meta Volume</p>
                                    <p className="font-bold text-base text-slate-800 mt-0.5">{volumeGoal} un</p>
                                </div>
                            </div>
                            {taxCredit > 0 && (
                                <div className="bg-emerald-50 border border-emerald-100 rounded-lg p-2.5 text-[10px] text-emerald-800 flex items-start gap-1.5 shadow-sm">
                                    <Info className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                                    <p className="leading-snug">Crédito de imposto de <strong>{fmt.format(taxCredit)}</strong> aplicado aos cálculos.</p>
                                </div>
                            )}
                        </div>

                        {/* Marketplace prices selector */}
                        <div className="space-y-3 mt-auto">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Store className="w-3 h-3" />
                                Preços Recomendados
                            </h4>
                            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
                                {calculatedPrices.map((m) => {
                                    const mktInfo = marketplaces.find(mp => mp.id === m.id)
                                    const isSelected = selectedMarketplaceId === m.id
                                    return (
                                        <button
                                            key={m.id}
                                            onClick={() => setSelectedMarketplaceId(m.id)}
                                            className={cn(
                                                "w-full flex justify-between items-center p-3 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors text-[11px] text-left outline-none",
                                                isSelected && mktInfo?.bgSelected
                                            )}
                                        >
                                            <span className={cn("font-bold uppercase tracking-tight", mktInfo?.color)}>
                                                {mktInfo?.displayName || m.name}
                                            </span>
                                            <span className="font-mono font-bold text-slate-900">
                                                {fmt.format(m.price)}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </div>

                    {/* --- COLUNA DIREITA (SIMULADOR & DRE) --- */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white">
                        
                        {/* Header DRE */}
                        <div className={cn(
                            "px-5 py-3.5 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white border-slate-100" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <DialogTitle className="text-base font-bold text-slate-900 leading-none">
                                    Simulador de Metas
                                </DialogTitle>
                                <DialogDescription className="sr-only">
                                    Simule margens de contribuição e veja preços sugeridos.
                                </DialogDescription>
                                <p className="text-[10px] text-slate-400 mt-1 uppercase font-semibold">
                                    Canal Ativo: <span className="font-bold text-slate-700">{activeMarketplace.displayName}</span>
                                </p>
                            </div>
                            <div className={cn(
                                "flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-black tracking-tight transition-colors shadow-sm",
                                isProfitable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
                            )}>
                                {isProfitable ? "LUCRO" : "PREJUÍZO"}
                            </div>
                        </div>

                        {/* Conteúdo Central */}
                        <div className="p-5 flex-1 space-y-5">
                            
                            {/* Input da Margem Alvo */}
                            <div className="flex items-end gap-5 bg-slate-50/50 p-4 rounded-xl border border-slate-100 shadow-inner">
                                <div className="flex-1 space-y-1.5">
                                    <Label className="text-[9px] text-slate-400 uppercase font-bold tracking-wider">Margem Alvo Desejada (MC%)</Label>
                                    <div className="relative group">
                                        <Input
                                            type="number"
                                            className="pr-8 h-10 text-xl font-bold text-slate-900 border-slate-200 focus-visible:ring-blue-500 bg-white transition-all shadow-sm text-right font-mono"
                                            value={targetMargin}
                                            onChange={(e) => setTargetMargin(Number(e.target.value))}
                                            step="0.1"
                                        />
                                        <span className="absolute right-3 top-2.5 text-slate-400 font-bold text-sm pointer-events-none">%</span>
                                    </div>
                                </div>
                                <div className="text-right pb-0.5">
                                    <p className="text-[9px] text-slate-400 uppercase font-bold mb-0.5">Preço Recomendado</p>
                                    <div className="text-xl font-black tracking-tighter tabular-nums text-slate-900">
                                        {fmt.format(activeMarketplace.price || 0)}
                                    </div>
                                </div>
                            </div>

                            {/* DRE Breakdown */}
                            <div className="space-y-3">
                                <div className="flex justify-between items-baseline text-xs pb-1.5 border-b border-dashed border-slate-200">
                                    <span className="text-slate-500 font-medium">Preço de Venda Praticado</span>
                                    <span className="font-bold text-slate-900">{fmt.format(activeMarketplace.price || 0)}</span>
                                </div>

                                <div className="space-y-1.5 pl-3 border-l-2 border-slate-200 text-[11px]">
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) CMV (Custo do Produto)</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(cost)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) Comissão ({financial.commissionRate.toFixed(1)}%)</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(financial.commissionVal)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) Frete ({financial.freightRate.toFixed(1)}%)</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(financial.freightVal)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) Logística Fixa</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(financial.logistics)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) Impostos ({(configs.tax_percent || 0).toFixed(2)}%)</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(financial.taxVal)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-500">(-) ADS ({(configs.ads_percent || 0).toFixed(1)}%)</span>
                                        <span className="text-red-500 font-medium tabular-nums">{fmt.format(financial.adsVal)}</span>
                                    </div>
                                    {taxCredit > 0 && (
                                        <div className="flex justify-between font-medium text-emerald-600">
                                            <span>(+) Crédito Tributário (ICMS)</span>
                                            <span className="tabular-nums">+{fmt.format(taxCredit)}</span>
                                        </div>
                                    )}
                                </div>

                                {/* Margem e Lucro Unitário */}
                                <div className="mt-3 p-3 bg-slate-900 rounded-lg text-white shadow-xl shadow-slate-900/10 flex justify-between items-center transition-all hover:bg-slate-950">
                                    <div className="space-y-0.5">
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Resultado Unitário</span>
                                        <p className="text-[10px] text-slate-300 opacity-80 leading-none">Lucro Líquido (MC %)</p>
                                    </div>
                                    <div className={cn(
                                        "text-base font-black tabular-nums drop-shadow-md",
                                        isProfitable ? "text-emerald-400" : "text-red-400"
                                    )}>
                                        {fmt.format(financial.profit)} ({financial.marginPct.toFixed(1)}%)
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Footer Ações */}
                        <DialogFooter className="p-4 border-t border-slate-100 bg-slate-50/80 mt-auto">
                            <Button
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                                className="mr-auto h-8 text-[10px] font-bold text-slate-500 hover:text-slate-900 uppercase tracking-widest"
                            >
                                Cancelar
                            </Button>
                            
                            <div className="flex items-center gap-4">
                                <div className="text-right hidden sm:block">
                                    <p className="text-[9px] text-slate-400 uppercase font-black tracking-widest leading-none">
                                        Resultado Total ({volumeGoal} un)
                                    </p>
                                    <p className={cn(
                                        "text-sm font-black tabular-nums leading-none mt-1",
                                        isProfitable ? "text-emerald-600" : "text-red-600"
                                    )}>
                                        {fmt.format(financial.totalProfit)}
                                    </p>
                                </div>
                                <Button
                                    onClick={handleSave}
                                    size="sm"
                                    className="px-6 h-9 font-bold shadow-md bg-slate-900 hover:bg-slate-950 text-white transition-all active:scale-95 text-xs rounded-lg"
                                >
                                    Aplicar na Tabela
                                </Button>
                            </div>
                        </DialogFooter>

                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
