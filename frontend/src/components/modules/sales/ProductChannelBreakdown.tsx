import React, { useEffect, useState } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import api from "@/services/api"
import { Loader2, Store, Package, ChevronDown, ChevronRight, TrendingUp, TrendingDown } from "lucide-react"
import { cn, getMarginColorClass } from "@/lib/utils"
import { TableRow, TableCell } from "@/components/ui/table"
import { useMarketplaceConfigs, useFinancialConfigs } from "@/hooks/use-app-config"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    startDate?: Date
    endDate?: Date
}

interface ChannelDREDetailsProps {
    channel: ProductChannelStats
    marketplaceConfigs: Record<string, { commission?: number, freight?: number, multiplier?: number }>
    globalConfigs: { tax_percent: number, commission_percent: number, ads_percent: number, logistics_percent: number, freight_percent: number }
}

function ChannelDREDetails({ channel, marketplaceConfigs, globalConfigs }: ChannelDREDetailsProps) {
    // Get specific rates for this marketplace or fallback to globals
    const rawName = channel.channel.split(' ')[0].toUpperCase()
    const mkpConfig = marketplaceConfigs[rawName] || {}

    const commRate = mkpConfig.commission ?? (globalConfigs.commission_percent * 100)
    const freightRate = mkpConfig.freight ?? (globalConfigs.freight_percent * 100)
    const taxRate = globalConfigs.tax_percent * 100
    const logisticsRate = globalConfigs.logistics_percent
    const logisticsVal = channel.logistics_amount || 0
    
    const profit = (channel.total_revenue || 0) - 
                   (channel.commission_amount || 0) - 
                   (channel.freight_amount || 0) - 
                   (channel.tax_amount || 0) - 
                   (channel.logistics_amount || 0) - 
                   (channel.cost || 0) - 
                   (channel.ads_spend || 0)

    const isProfitable = profit >= 0

    return (
        <div className="py-4 px-6 bg-white dark:bg-slate-900 border-x border-b border-slate-100 dark:border-slate-800 shadow-inner overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* DRE Breakdown */}
                <div className="space-y-3">
                    <div className="flex justify-between items-baseline text-xs font-bold text-slate-400 uppercase tracking-wider pb-1 border-b border-slate-100 dark:border-slate-800">
                        <span>Detalhamento Financeiro</span>
                        <span>Valor Total</span>
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Receita Bruta</span>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue)}
                            </span>
                        </div>

                        <div className="space-y-1.5 pl-3 border-l-2 border-slate-100 dark:border-slate-800">
                            {[
                                { label: `(-) Comissão (${commRate.toFixed(1)}%)`, value: channel.commission_amount },
                                { label: `(-) Frete (${freightRate.toFixed(1)}%)`, value: channel.freight_amount },
                                { label: `(-) Logística (${logisticsRate.toFixed(1)}%)`, value: channel.logistics_amount },
                                { label: `(-) Impostos (${taxRate.toFixed(2)}%)`, value: channel.tax_amount },
                                { label: "(-) CMV (Custo Produto)", value: channel.cost },
                                { label: "(-) ADS (Investimento)", value: channel.ads_spend },
                            ].map((item, idx) => (
                                <div key={idx} className="flex justify-between text-[13px]">
                                    <span className="text-slate-500">{item.label}</span>
                                    <span className="text-rose-500 font-medium tabular-nums">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value || 0)}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 mt-2">
                            <div className="flex justify-between items-center group">
                                <div className="space-y-0.5">
                                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-tight">Resultado Líquido</span>
                                    <p className="text-[10px] text-slate-400 leading-none italic">Margem final após custos</p>
                                </div>
                                <div className={cn(
                                    "text-xl font-black tabular-nums",
                                    isProfitable ? "text-emerald-500" : "text-rose-500"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(profit)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Performance & Context */}
                <div className="flex flex-col justify-between">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border border-slate-100 dark:border-slate-800 space-y-4">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Eficiência de Operação</span>
                            <div className={cn(
                                "flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold",
                                isProfitable ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                            )}>
                                {isProfitable ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                                {isProfitable ? "EM OPERAÇÃO" : "CRÍTICO"}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase">Volume</p>
                                <p className="text-lg font-black text-slate-700 dark:text-slate-300 tabular-nums">{channel.items_sold} <span className="text-xs font-normal text-slate-400">un</span></p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] text-slate-400 font-bold uppercase">Ticket Médio</p>
                                <p className="text-lg font-black text-slate-700 dark:text-slate-300 tabular-nums">
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue / (channel.items_sold || 1))}
                                </p>
                            </div>
                        </div>

                        <div className="pt-2">
                            <p className="text-[10px] text-slate-400 font-bold uppercase mb-2">Composição de Preço</p>
                            <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full flex overflow-hidden">
                                <div className="h-full bg-indigo-500" style={{ width: '40%' }} title="Impostos + Comissão" />
                                <div className="h-full bg-amber-500" style={{ width: '30%' }} title="CMV" />
                                <div className={cn("h-full", isProfitable ? "bg-emerald-500" : "bg-rose-500")} style={{ width: '30%' }} title="Margem" />
                            </div>
                            <div className="flex gap-3 mt-2 text-[9px] font-medium text-slate-400">
                                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-indigo-500" /> Taxas</div>
                                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-amber-500" /> CMV</div>
                                <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Margem</div>
                            </div>
                        </div>
                    </div>
                    
                    <p className="text-[10px] text-slate-400 mt-4 leading-relaxed italic">
                        * Valores baseados em dados históricos e configurações vigentes de marketplace. 
                        Impostos e logística calculados conforme regra tributária ativa.
                    </p>
                </div>
            </div>
        </div>
    )
}

export function ProductChannelBreakdown({ sku, productName, startDate, endDate }: ProductChannelBreakdownProps) {
    const [data, setData] = useState<ProductChannelStats[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const [expandedChannel, setExpandedChannel] = useState<string | null>(null)

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const globalConfigs = useFinancialConfigs()

    useEffect(() => {
        const fetchData = async () => {
            if (!sku || sku === "undefined") {
                setLoading(false)
                return
            }

            setLoading(true)
            try {
                const params = new URLSearchParams()
                if (startDate) params.append("start_date", startDate.toISOString().split('T')[0])
                if (endDate) params.append("end_date", endDate.toISOString().split('T')[0])

                const response = await api.get<ProductChannelStats[]>(`/sales/analytics/product/${sku}/channels?${params.toString()}`)
                setData(response.data)
            } catch (err) {
                console.error(err)
                setError(true)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [sku, startDate, endDate])

    if (!sku || sku === "undefined") return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="p-8 text-center text-slate-500 border-b border-slate-100">
                <Package className="h-5 w-5 text-slate-300 mx-auto mb-2" />
                <p className="font-medium text-sm">SKU não identificado</p>
            </TableCell>
        </TableRow>
    )

    if (loading) return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="py-8 text-center text-slate-500 border-b border-slate-100">
                <Loader2 className="animate-spin h-5 w-5 mx-auto text-indigo-500" />
            </TableCell>
        </TableRow>
    )

    if (error) return (
        <TableRow className="bg-rose-50/30">
            <TableCell colSpan={6} className="py-4 text-center text-rose-500 text-sm border-b border-rose-100">
                Erro ao carregar canais
            </TableCell>
        </TableRow>
    )

    if (!data.length) return (
        <TableRow className="bg-slate-50/40 dark:bg-slate-900/20">
            <TableCell colSpan={6} className="py-6 text-center text-slate-500 text-sm border-b border-slate-100">
                Nenhum canal encontrado
            </TableCell>
        </TableRow>
    )

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    const toggleExpand = (channelName: string) => {
        setExpandedChannel(expandedChannel === channelName ? null : channelName)
    }

    return (
        <>
            {data.map((channel) => {
                const share = (channel.total_revenue / grandTotal) * 100
                const channelName = channel.channel.replace(" ANIMO SHOP", "").trim() || 'Marketplace'
                const isExpanded = expandedChannel === channel.channel

                return (
                    <React.Fragment key={channel.channel}>
                        <TableRow
                            className={cn(
                                "bg-slate-50/40 dark:bg-slate-900/20 hover:bg-slate-100/50 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors duration-200",
                                isExpanded && "bg-white dark:bg-slate-800 shadow-sm z-10"
                            )}
                            onClick={() => toggleExpand(channel.channel)}
                        >
                            <TableCell className="border-r border-slate-100/50 dark:border-slate-800/50"></TableCell>
                            <TableCell className="py-3 px-4">
                                <div className="flex items-center gap-3 pl-4">
                                    <div className={cn(
                                        "p-1.5 rounded transition-all duration-200",
                                        isExpanded ? "bg-indigo-500 text-white shadow-md shadow-indigo-100" : "bg-indigo-100/50 dark:bg-indigo-500/10 text-indigo-500"
                                    )}>
                                        <Store className="h-3.5 w-3.5" />
                                    </div>
                                    <div className="flex flex-col">
                                        <div className="font-semibold text-slate-700 dark:text-slate-300 text-sm flex items-center gap-2 uppercase tracking-tight">
                                            {channelName}
                                            <span className="text-[10px] bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded shadow-sm border border-slate-200 dark:border-slate-700 text-slate-500 font-medium">
                                                {share.toFixed(1)}%
                                            </span>
                                            {isExpanded ? <ChevronDown className="h-3 w-3 text-indigo-500" /> : <ChevronRight className="h-3 w-3 text-slate-400" />}
                                        </div>
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell className="text-center font-medium text-slate-600 dark:text-slate-400 text-sm py-3">
                                {channel.orders_count}
                            </TableCell>
                            <TableCell className="text-center text-slate-500 text-sm py-3">
                                {channel.items_sold}
                            </TableCell>
                            <TableCell className="text-right py-3 px-4">
                                <div className="font-semibold text-slate-700 dark:text-slate-300 text-sm">
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(channel.total_revenue)}
                                </div>
                            </TableCell>
                            <TableCell className="text-center py-3 px-6">
                                {channel.margin_percent !== undefined && (
                                    <span className={cn(
                                        "inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold min-w-[3.5rem]",
                                        getMarginColorClass(channel.margin_percent)
                                    )}>
                                        {channel.margin_percent.toFixed(1)}%
                                    </span>
                                )}
                            </TableCell>
                        </TableRow>
                        {isExpanded && (
                            <TableRow className="hover:bg-transparent border-none">
                                <TableCell colSpan={6} className="p-0 border-none">
                                    <ChannelDREDetails 
                                        channel={channel} 
                                        marketplaceConfigs={marketplaceConfigs}
                                        globalConfigs={globalConfigs}
                                    />
                                </TableCell>
                            </TableRow>
                        )}
                    </React.Fragment>
                )
            })}
        </>
    )
}
