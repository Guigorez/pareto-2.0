import React, { useState, useMemo, useEffect } from "react"
import { History, CalendarIcon, Package, ArrowUpRight, TrendingUp, Store, ShoppingBag, ShoppingCart, ChevronDown } from "lucide-react"
import { format, subDays } from "date-fns"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { motion, AnimatePresence } from "framer-motion"

import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"
import api from "@/services/api"
import { 
    resolveMarketplaceCommission, 
    estimateMarketplaceTargetPrice,
} from "@/lib/marketplace-rules"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"

type ProductChannelSales = {
    items_sold?: number
    total_revenue?: number
}

export interface PriceSimulatorDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    productName: string;
    sku: string;
    stock?: number | null;
    initialPrice: number;
    volume: number;
    cmv: number;
    taxCredit?: number;
    adsValue?: number;
    otherCosts?: number;
    configs: {
        tax_percent: number;
        commission_percent: number;
        freight_percent: number;
        logistics_fixed_per_order?: number;
        logistics_fixed_per_item?: number;
        ads_percent: number;
    };
    onSave: (newPrice: number) => void;
    periodStart?: string;
}

export function PriceSimulatorDialog({
    open,
    onOpenChange,
    productName,
    sku,
    stock = null,
    initialPrice,
    volume,
    cmv,
    taxCredit = 0,
    adsValue = 0,
    otherCosts = 0,
    configs,
    onSave,
    periodStart
}: PriceSimulatorDialogProps) {
    const [price, setPrice] = useState(initialPrice)
    const [taxCreditValue, setTaxCreditValue] = useState(taxCredit)
    const [date, setDate] = useState<DateRange | undefined>({
        from: subDays(new Date(), 6),
        to: new Date(),
    })
    const [salesData, setSalesData] = useState<{ volume: number, revenue: number } | null>(null)
    const [isLoadingSales, setIsLoadingSales] = useState(false)

    const [suggestionMode, setSuggestionMode] = useState<'suggest' | 'compare'>('suggest')
    const [expandedMkt, setExpandedMkt] = useState<number | null>(null)

    // Reset price when dialog opens
    useEffect(() => {
        if (open) {
            setPrice(initialPrice)
            setTaxCreditValue(taxCredit)
            setExpandedMkt(null)
            
            // Set default date range to 7 days before periodStart
            if (periodStart) {
                const startDate = new Date(periodStart + 'T00:00:00')
                setDate({
                    from: subDays(startDate, 7),
                    to: subDays(startDate, 1),
                })
            } else {
                // Fallback to the last 7 calendar days if no planning period is available.
                setDate({
                    from: subDays(new Date(), 6),
                    to: new Date(),
                })
            }
        }
    }, [open, initialPrice, periodStart])

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const financialConfigs = useFinancialConfigs()

    // Fetch Recent Sales
    useEffect(() => {
        if (!sku || !date?.from || !date?.to || !open) return

        const controller = new AbortController()
        let isCurrentRequest = true

        const fetchRecentSales = async () => {
            setIsLoadingSales(true)
            try {
                const start = format(date.from!, 'yyyy-MM-dd')
                const end = format(date.to!, 'yyyy-MM-dd')
                const response = await api.get(
                    `/sales/analytics/product/${sku}/channels?start_date=${start}&end_date=${end}`,
                    { signal: controller.signal }
                )

                const items: ProductChannelSales[] = response.data || []
                const totalVolume = items.reduce((acc, item) => acc + (item.items_sold || 0), 0)
                const totalRevenue = items.reduce((acc, item) => acc + (item.total_revenue || 0), 0)

                if (!isCurrentRequest) return
                setSalesData({ volume: totalVolume, revenue: totalRevenue })
            } catch (err) {
                if (!isCurrentRequest || controller.signal.aborted) return
                console.error("Error fetching recent sales:", err)
                setSalesData(null)
            } finally {
                if (!isCurrentRequest) return
                setIsLoadingSales(false)
            }
        }

        fetchRecentSales()
        return () => {
            isCurrentRequest = false
            controller.abort()
        }
    }, [sku, date])

    const financial = useMemo(() => {
        const taxPct = (configs?.tax_percent ?? financialConfigs.tax_percent) / 100
        const commissionPct = (configs?.commission_percent ?? financialConfigs.commission_percent) / 100
        const freightPct = (configs?.freight_percent ?? financialConfigs.freight_percent) / 100
        const logisticsVal = (configs?.logistics_fixed_per_order ?? financialConfigs.logistics_fixed_per_order) + (configs?.logistics_fixed_per_item ?? financialConfigs.logistics_fixed_per_item)
        
        const unitTax = price * taxPct
        const unitCommission = price * commissionPct
        const unitFreight = price * freightPct
        
        const totalRevenue = price * volume
        const totalCmv = cmv * volume
        const totalTax = unitTax * volume
        const totalCommission = unitCommission * volume
        const totalFreight = unitFreight * volume
        const totalLogistics = logisticsVal * volume
        const totalAds = adsValue > 0 ? adsValue : price * ((configs?.ads_percent ?? financialConfigs.ads_percent) / 100) * volume
        const totalOther = otherCosts
        const totalTaxCredit = taxCreditValue * volume
        
        const totalCosts = totalCmv + totalTax + totalCommission + totalFreight + totalLogistics + totalAds + totalOther - totalTaxCredit
        const totalProfit = totalRevenue - totalCosts
        const marginPct = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0
        
        return {
            totalRevenue, totalCmv, totalTax, totalCommission, totalFreight,
            totalLogistics, totalAds, totalOther, totalProfit, marginPct,
            unitProfit: volume > 0 ? totalProfit / volume : 0
        }
    }, [price, volume, cmv, configs, financialConfigs, adsValue, otherCosts])

    const isProfitable = financial.totalProfit > 0

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-screen-xl w-[92vw] max-h-[90vh] p-0 overflow-hidden bg-white border-0 shadow-2xl flex flex-col">
                <DialogTitle className="sr-only">Simulador de Preços - {productName}</DialogTitle>
                <DialogDescription className="sr-only">Ferramenta para simular rentabilidade e margens de venda.</DialogDescription>
                <div className="grid grid-cols-12 flex-1 overflow-hidden">

                    {/* --- LEFT COLUMN (CONTEXT & INPUTS) --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50/80 border-r border-slate-200 flex flex-col h-[90vh]">
                        <div className="p-6 lg:p-8 overflow-y-auto flex-1 space-y-8 scrollbar-thin">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-6">
                                    Parâmetros da Simulação
                                </p>
                                <div className="space-y-5">
                                    <div className="space-y-2">
                                        <Label className="text-sm font-semibold text-slate-600">Produto Selecionado</Label>
                                        <div className="h-11 px-4 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 flex items-center justify-between shadow-sm">
                                            <span className="truncate">{productName}</span>
                                            {sku && <span className="ml-3 shrink-0 text-[10px] text-muted-foreground font-mono bg-slate-100 px-2 py-0.5 rounded">SKU: {sku}</span>}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-sm font-semibold text-slate-600">Volume (un)</Label>
                                            <Input
                                                type="number"
                                                value={volume}
                                                readOnly
                                                className="h-11 bg-slate-100 border-slate-200 text-slate-500 shadow-sm"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-sm font-semibold text-slate-600">CMV (Unit)</Label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-3 text-slate-400 font-semibold text-sm">R$</span>
                                                <Input
                                                    type="number"
                                                    value={cmv}
                                                    readOnly
                                                    className="h-11 pl-10 bg-slate-100 border-slate-200 text-slate-500 shadow-sm"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-sm font-semibold text-slate-600 flex items-center gap-2">
                                            Crédito Tributário (ICMS)
                                            <span className="bg-emerald-100 text-emerald-700 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase">Soma ao Lucro</span>
                                        </Label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-3 text-slate-400 font-semibold text-sm">R$</span>
                                            <Input
                                                type="number"
                                                value={taxCreditValue}
                                                readOnly
                                                className="h-11 pl-10 bg-slate-100 border-slate-200 text-slate-500 shadow-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <Separator className="bg-slate-200" />

                            {/* Histórico de Vendas */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                        <History className="w-3 h-3" />
                                        Histórico de Vendas
                                    </h4>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-7 px-2 text-[9px] font-bold bg-white border-slate-200 text-slate-600 hover:text-blue-600"
                                            >
                                                <CalendarIcon className="mr-1 h-3 w-3" />
                                                {date?.from ? (
                                                    date.to ? (
                                                        <>{format(date.from, "dd/MM", { locale: ptBR })} - {format(date.to, "dd/MM", { locale: ptBR })}</>
                                                    ) : (
                                                        format(date.from, "dd/MM", { locale: ptBR })
                                                    )
                                                ) : "Filtrar"}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="end">
                                            <Calendar
                                                initialFocus
                                                mode="range"
                                                defaultMonth={date?.from}
                                                selected={date}
                                                onSelect={setDate}
                                                numberOfMonths={1}
                                                locale={ptBR}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1 flex items-center gap-1">
                                            <Package className="w-2.5 h-2.5" /> Saldo Estoque
                                        </p>
                                        <p className={cn(
                                            "font-black text-base",
                                            stock !== null && stock <= 0 ? "text-rose-600" : "text-slate-800"
                                        )}>
                                            {stock !== null ? stock : "--"} <span className="text-[10px] font-normal text-slate-400">un</span>
                                        </p>
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1 flex items-center gap-1">
                                            <History className="w-2.5 h-2.5" /> Vendido
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-12 animate-pulse bg-slate-100 rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 text-base">
                                                {salesData?.volume || 0} <span className="text-[10px] font-normal text-slate-400">un</span>
                                            </p>
                                        )}
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1 flex items-center gap-1">
                                            <ArrowUpRight className="w-2.5 h-2.5" /> Tícket Médio
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-12 animate-pulse bg-slate-100 rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 text-base">
                                                R$ {(salesData?.volume && salesData.volume > 0 ? (salesData.revenue / salesData.volume) : 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        )}
                                    </div>
                                    <div className="bg-white p-3 rounded-lg border border-slate-100 shadow-sm transition-all hover:border-emerald-100">
                                        <p className="text-[9px] text-slate-400 uppercase font-bold mb-1 flex items-center gap-1">
                                            <TrendingUp className="w-2.5 h-2.5" /> Receita
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-20 animate-pulse bg-slate-100 rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 text-base text-emerald-600">
                                                R$ {salesData?.revenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Marketplace Suggestions */}
                            <div className="space-y-3">
                                <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Store className="w-3 h-3" />
                                    Sugestão Marketplaces
                                </h4>
                                <div className="flex bg-slate-100 p-1 rounded-md mb-2">
                                    <button
                                        onClick={() => setSuggestionMode('suggest')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'suggest' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                        )}
                                    >
                                        Manter Margem
                                    </button>
                                    <button
                                        onClick={() => setSuggestionMode('compare')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'compare' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                                        )}
                                    >
                                        Comparar
                                    </button>
                                </div>
                                <div className="bg-white rounded-lg border border-slate-100 shadow-sm overflow-hidden">
                                    {[
                                        { name: 'Shopee', multiplier: 1.18, icon: ShoppingBag, color: 'text-orange-500', key: 'SHOPEE' },
                                        { name: 'Mercado Livre', multiplier: 1.16, icon: ShoppingCart, color: 'text-yellow-500', key: 'ML' },
                                        { name: 'Magalu', multiplier: 1.15, icon: ShoppingCart, color: 'text-blue-600', key: 'MAGALU' },
                                        { name: 'Amazon', multiplier: 1.12, icon: Store, color: 'text-slate-700', key: 'AMAZON' },
                                    ].map((mkt, idx) => {
                                        const mktConfig = marketplaceConfigs[mkt.key] || {}

                                        const resolvedCommission = resolveMarketplaceCommission(
                                            price, mktConfig, configs.commission_percent
                                        )
                                        const mktCommissionRate = resolvedCommission.commissionPercent / 100
                                        const mktFreightRate = (mktConfig.freight ?? configs.freight_percent) / 100
                                        const taxRate = configs.tax_percent / 100
                                        const unitLogistics = (configs.logistics_fixed_per_order ?? financialConfigs.logistics_fixed_per_order) + (configs.logistics_fixed_per_item ?? financialConfigs.logistics_fixed_per_item)
                                        const mktAdsRate = financial.totalRevenue > 0 ? (adsValue > 0 ? adsValue : financial.totalAds) / financial.totalRevenue : 0
                                        const mktPixRate = resolvedCommission.pixSubsidyPercent / 100

                                        const unitOther = volume > 0 ? otherCosts / volume : 0
                                        const fixedUnitCosts = cmv + unitOther

                                        let mktPrice = 0, mktProfit = 0, mktMarginPct = 0, mktCommission = 0
                                        let mktFreight = 0, mktLogistics = 0, mktTax = 0, mktAds = 0, mktPixSubsidy = 0

                                        if (suggestionMode === 'compare') {
                                            mktPrice = price
                                            mktCommission = resolvedCommission.commissionAmount
                                            mktFreight = mktPrice * mktFreightRate
                                            mktLogistics = unitLogistics
                                            mktTax = mktPrice * taxRate
                                            mktAds = mktPrice * mktAdsRate
                                            mktPixSubsidy = resolvedCommission.pixSubsidyAmount
                                            mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktAds - mktPixSubsidy - fixedUnitCosts + taxCreditValue
                                            mktMarginPct = mktPrice > 0 ? (mktProfit / mktPrice) * 100 : 0
                                        } else {
                                            const targetMarginPct = financial.marginPct / 100
                                            const totalVariableRates = mktCommissionRate + mktFreightRate + taxRate + mktAdsRate + mktPixRate + targetMarginPct

                                            if (totalVariableRates >= 1) {
                                                mktPrice = (fixedUnitCosts + unitLogistics) > 0 ? (fixedUnitCosts + unitLogistics) * 2 : price
                                                mktProfit = 0; mktMarginPct = 0;
                                                const fallbackResolved = resolveMarketplaceCommission(mktPrice, mktConfig, configs.commission_percent)
                                                mktCommission = fallbackResolved.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktLogistics = unitLogistics
                                                mktTax = mktPrice * taxRate
                                                mktAds = mktPrice * mktAdsRate
                                                mktPixSubsidy = fallbackResolved.pixSubsidyAmount
                                            } else {
                                                mktPrice = estimateMarketplaceTargetPrice({
                                                    seedPrice: price, fixedUnitCosts: fixedUnitCosts + unitLogistics, freightRate: mktFreightRate,
                                                    taxRate, logisticsRate: 0, adsRate: mktAdsRate, targetMarginPct,
                                                    marketplaceConfig: mktConfig, fallbackCommissionPercent: configs.commission_percent,
                                                })
                                                const pricedResolved = resolveMarketplaceCommission(mktPrice, mktConfig, configs.commission_percent)
                                                mktCommission = pricedResolved.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktLogistics = unitLogistics
                                                mktTax = mktPrice * taxRate
                                                mktAds = mktPrice * mktAdsRate
                                                mktPixSubsidy = pricedResolved.pixSubsidyAmount
                                                mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktAds - mktPixSubsidy - fixedUnitCosts + taxCreditValue
                                                mktMarginPct = financial.marginPct
                                            }
                                        }

                                        const mktIsProfitable = mktProfit > 0
                                        const isExpanded = expandedMkt === idx

                                        return (
                                            <div key={idx} className="border-b border-slate-50 last:border-0">
                                                <button
                                                    onClick={() => setExpandedMkt(isExpanded ? null : idx)}
                                                    className="w-full flex justify-between items-center p-3 hover:bg-slate-50 transition-colors text-[11px] outline-none"
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <mkt.icon className={cn("w-3 h-3", mkt.color)} />
                                                        <span className="font-bold text-slate-700 uppercase tracking-tight">{mkt.name}</span>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex items-center gap-1.5 font-bold text-slate-900 tabular-nums">
                                                            <span>R$ {mktPrice.toFixed(2)}</span>
                                                            <span className="text-slate-300 font-normal">|</span>
                                                            <span className={cn(
                                                                "font-black",
                                                                mktMarginPct >= 20 ? "text-emerald-600" :
                                                                mktMarginPct > 0 ? "text-amber-600" :
                                                                "text-red-600"
                                                            )}>
                                                                Margem: {mktMarginPct.toFixed(2).replace('.', ',')}%
                                                            </span>
                                                        </div>
                                                        <ChevronDown className={cn("w-3 h-3 text-slate-400 transition-transform duration-300", isExpanded && "rotate-180")} />
                                                    </div>
                                                </button>

                                                <AnimatePresence>
                                                    {isExpanded && (
                                                        <motion.div
                                                            initial={{ height: 0, opacity: 0 }}
                                                            animate={{ height: 'auto', opacity: 1 }}
                                                            exit={{ height: 0, opacity: 0 }}
                                                            transition={{ duration: 0.3, ease: 'easeInOut' }}
                                                            className="overflow-hidden bg-slate-50/50"
                                                        >
                                                            <div className="p-3 pt-0 space-y-1.5 border-t border-slate-100/50">
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500">
                                                                    <span>Receita Bruta ({mkt.name})</span>
                                                                    <span className="font-medium text-slate-700">R$ {mktPrice.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) Comissão ({(mktCommissionRate * 100).toFixed(1)}%)</span>
                                                                    <span>R$ {mktCommission.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) Frete ({(mktFreightRate * 100).toFixed(1)}%)</span>
                                                                    <span>R$ {mktFreight.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) Logística (Real)</span>
                                                                    <span>R$ {mktLogistics.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) Impostos ({(configs.tax_percent).toFixed(2)}%)</span>
                                                                    <span>R$ {mktTax.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) CMV (Custo Produto)</span>
                                                                    <span>R$ {cmv.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) ADS (Valor Absoluto)</span>
                                                                    <span>R$ {mktAds.toFixed(2)}</span>
                                                                </div>
                                                                {mktPixSubsidy > 0 && (
                                                                    <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                        <span>(-) Subsídio Pix ({(resolvedCommission.pixSubsidyPercent).toFixed(1)}%)</span>
                                                                        <span>R$ {mktPixSubsidy.toFixed(2)}</span>
                                                                    </div>
                                                                )}
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500/80 italic">
                                                                    <span>(-) Outros Custos</span>
                                                                    <span>R$ {otherCosts.toFixed(2)}</span>
                                                                </div>
                                                                {taxCreditValue > 0 && (
                                                                    <div className="flex justify-between items-center text-[10px] text-emerald-600/80 italic font-medium">
                                                                        <span>(+) Crédito de ICMS/Imposto</span>
                                                                        <span>R$ {taxCreditValue.toFixed(2)}</span>
                                                                    </div>
                                                                )}
                                                                <div className="pt-1.5 mt-1.5 border-t border-slate-200 flex justify-between items-center">
                                                                    <span className="font-bold text-[10px] text-slate-600">Margem Líquida</span>
                                                                    <span className={cn(
                                                                        "font-black text-[11px]",
                                                                        mktIsProfitable ? "text-emerald-600" : "text-red-600"
                                                                    )}>
                                                                        R$ {mktProfit.toFixed(2)} ({mktMarginPct.toFixed(2).replace('.', ',')}%)
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>

                        {/* Pinned Bottom Action Button */}
                        <div className="p-6 lg:p-8 border-t border-slate-200 bg-white">
                            <Button 
                                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold h-12 rounded-xl text-sm tracking-wide"
                                onClick={() => {
                                    onSave(price)
                                    onOpenChange(false)
                                }}
                            >
                                Confirmar e Aplicar na Luneta
                            </Button>
                        </div>
                    </div>

                    {/* --- RIGHT COLUMN (DRE SIMULATOR) --- */}
                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white h-[90vh]">
                        {/* Header Compacto */}
                        <div className={cn(
                            "px-6 lg:px-8 py-4 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white border-slate-100" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <h3 className="text-xl font-bold text-slate-900 leading-none">
                                    Simulador DRE (Total)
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

                        <div className="p-6 lg:p-8 flex-1 overflow-y-auto space-y-8 scrollbar-thin">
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
                                        {financial.marginPct.toFixed(2).replace('.', ',')}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-sm pb-2 border-b border-dashed border-slate-200">
                                    <span className="text-slate-500 font-medium tracking-tight">Receita Bruta Total ({volume} un)</span>
                                    <span className="font-bold text-slate-900">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</span>
                                </div>

                                <div className="space-y-2.5 pl-4 border-l-2 border-slate-100 text-sm">
                                    {[
                                        { label: `(-) Comissão (${(configs?.commission_percent ?? financialConfigs.commission_percent).toFixed(1)}%)`, value: financial.totalCommission },
                                        { label: `(-) Frete (${(configs?.freight_percent ?? financialConfigs.freight_percent).toFixed(1)}%)`, value: financial.totalFreight },
                                         { label: `(-) Logística (Real)`, value: financial.totalLogistics },
                                        { label: `(-) Impostos (${(configs?.tax_percent ?? financialConfigs.tax_percent).toFixed(2)}%)`, value: financial.totalTax },
                                        { label: "(-) CMV Total (Custo Produto)", value: financial.totalCmv },
                                        { label: `(-) ADS Total (Investimento)`, value: financial.totalAds },
                                        { label: "(-) Outros Custos Totais", value: financial.totalOther },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex justify-between group">
                                            <span className="text-slate-500 group-hover:text-slate-900 transition-colors">{item.label}</span>
                                            <span className="text-red-500 font-medium tabular-nums group-hover:bg-red-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                    {taxCreditValue > 0 && (
                                        <div className="flex justify-between group">
                                            <span className="text-emerald-600 font-medium group-hover:text-emerald-700 transition-colors">(+) Crédito de ICMS/Imposto</span>
                                            <span className="text-emerald-600 font-medium tabular-nums group-hover:bg-emerald-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(taxCreditValue * volume)}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Footer de Resumo */}
                        <div className="p-8 border-t border-slate-100 bg-slate-50/30 grid grid-cols-3 gap-4 items-center mt-auto">
                            <div className="space-y-1">
                                <p className="text-sm text-slate-500 font-medium">Você simulou um faturamento total de:</p>
                                <div className="space-y-0.5">
                                    <p className="text-2xl font-black text-slate-900 leading-tight">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-medium italic">
                                        Vendendo {volume} unidades a R$ {price.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm text-slate-500 font-medium text-right">Lucro Unitário:</p>
                                <p className={cn(
                                    "text-xl font-bold tabular-nums text-right",
                                    isProfitable ? "text-emerald-500" : "text-rose-500"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.unitProfit)}
                                </p>
                            </div>
                            <div className="text-right space-y-1">
                                <p className="text-sm text-slate-500 font-medium">Lucro Total Estimado:</p>
                                <p className={cn(
                                    "text-3xl font-black tabular-nums leading-tight",
                                    isProfitable ? "text-emerald-600" : "text-rose-600"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalProfit)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}


