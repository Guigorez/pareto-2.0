import React, { useEffect, useState } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import api from "@/services/api"
import { Loader2, ChevronDown, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
// import { TableRow, TableCell } from "@/components/ui/table" // Removed table dependency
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
    globalConfigs: { tax_percent: number, commission_percent: number, ads_percent: number, logistics_fixed_per_order: number, logistics_fixed_per_item: number, freight_percent: number, isLoading: boolean }
}

function ChannelDREDetails({ channel, marketplaceConfigs, globalConfigs }: ChannelDREDetailsProps) {
    const rawName = channel.channel.split(' ')[0].toUpperCase()
    const mkpConfig = marketplaceConfigs[rawName] || {}

    const commRate = mkpConfig.commission ?? globalConfigs.commission_percent
    const freightRate = mkpConfig.freight ?? globalConfigs.freight_percent
    const taxRate = globalConfigs.tax_percent
    const logisticsRate = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
    
    const profit = (channel.total_revenue || 0) - 
                   (channel.commission_amount || 0) - 
                   (channel.freight_amount || 0) - 
                   (channel.tax_amount || 0) - 
                   (channel.logistics_amount || 0) - 
                   (channel.cost || 0) - 
                   (channel.ads_spend || 0)

    const isProfitable = profit >= 0

    const formatCurrencyRaw = (value: number) => 
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    const revenue = channel.total_revenue || 1
    const totalTaxes = (channel.commission_amount || 0) + (channel.freight_amount || 0) + (channel.tax_amount || 0) + (channel.logistics_amount || 0)
    const ads = channel.ads_spend || 0
    const cost = channel.cost || 0
    
    // Percentages for the bar
    const taxesPct = Math.max(0, (totalTaxes / revenue) * 100)
    const adsPct = Math.max(0, (ads / revenue) * 100)
    const costPct = Math.max(0, (cost / revenue) * 100)
    const marginPct = Math.max(1, (profit / revenue) * 100) // Minimum 1% to show the segment

    return (
        <div className="py-8 space-y-8 animate-in fade-in slide-in-from-top-4 duration-500 font-mono">
            <div className="bg-slate-50/50 dark:bg-white/[0.02] rounded-2xl border border-slate-200 dark:border-white/5 p-6 md:p-8 flex flex-col lg:flex-row gap-8 lg:gap-12 mx-2 md:mx-6 overflow-hidden">
                
                {/* Visual Minimalista "Terminal / Ticket" - Lado Esquerdo */}
                <div className="flex-[3] lg:border-r border-dashed border-slate-200 dark:border-slate-800 pr-0 lg:pr-12">
                    <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-slate-400 border-b-2 border-slate-900 dark:border-white pb-3 mb-4">
                        <span>Lançamento</span>
                        <span className="hidden sm:block">[ TAXA ]</span>
                        <span className="w-24 text-right">Valor</span>
                    </div>

                    <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-bold uppercase">
                        <div className="flex justify-between items-center py-1 text-slate-900 dark:text-white">
                            <span className="flex-1">+ RECEITA BRUTA</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] opacity-20 tracking-widest">---</span>
                            <span className="w-24 text-right">{formatCurrencyRaw(channel.total_revenue || 0)}</span>
                        </div>
                        
                        <div className="h-4" /> {/* Spacer */}

                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- COMISSÃO</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">{commRate.toFixed(1)}%</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.commission_amount || 0)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- FRETE</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">{freightRate.toFixed(1)}%</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.freight_amount || 0)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- LOGÍSTICA</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">Real (R$)</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.logistics_amount || 0)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- IMPOSTOS</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">{taxRate.toFixed(2)}%</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.tax_amount || 0)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- CUSTO PRODUTO</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">{costPct.toFixed(1)}%</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.cost || 0)}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 hover:bg-slate-100 dark:hover:bg-white/10 px-2 -mx-2 rounded transition-colors group">
                            <span className="flex-1">- Custo ADS</span>
                            <span className="hidden sm:block w-16 text-center text-[9px] text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white">{adsPct.toFixed(1)}%</span>
                            <span className="w-24 text-right font-black">{formatCurrencyRaw(channel.ads_spend || 0)}</span>
                        </div>
                    </div>

                    <div className="flex justify-between items-center pt-4 mt-6 border-t-2 border-slate-900 dark:border-white">
                        <span className="text-[12px] font-black uppercase text-slate-900 dark:text-white tracking-widest">= RESULTADO</span>
                        <span className="w-16 text-center font-black text-slate-400 hidden sm:block">{marginPct.toFixed(1)}%</span>
                        <span className={cn(
                            "w-24 text-right text-[20px] font-black tracking-tighter tabular-nums",
                            isProfitable ? "text-emerald-500" : "text-rose-500"
                        )}>
                            {formatCurrencyRaw(profit)}
                        </span>
                    </div>
                </div>

                {/* Resumo Gráfico Minimalista - Lado Direito */}
                <div className="flex-[2] flex flex-col justify-center space-y-8">
                    <div className="space-y-6">
                        <div className="flex justify-between items-end border-b border-dashed border-slate-200 dark:border-slate-800 pb-2">
                            <p className="text-[10px] uppercase font-black text-slate-400 tracking-widest">Pedidos</p>
                            <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter tabular-nums">
                                {channel.items_sold} <span className="text-[10px] text-slate-400 font-bold uppercase ml-1 tracking-widest">UN</span>
                            </p>
                        </div>
                        <div className="flex justify-between items-end border-b border-dashed border-slate-200 dark:border-slate-800 pb-2">
                            <p className="text-[10px] uppercase font-black text-slate-400 tracking-widest">Ticket Médio</p>
                            <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter tabular-nums">
                                <span className="text-xs text-slate-500 mr-2">R$</span>
                                {formatCurrencyRaw(channel.total_revenue / (channel.items_sold || 1))}
                            </p>
                        </div>

                        {/* Composição em Barras Progressivas - Brutalist Soft */}
                        <div className="pt-2 space-y-4">
                            <p className="text-[10px] font-black text-slate-400 tracking-widest uppercase">Distribuição da Receita</p>
                            
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-[9px] font-black text-slate-500 uppercase tracking-widest">
                                    <span>Impostos / Operacional</span>
                                    <span>{taxesPct.toFixed(1)}%</span>
                                </div>
                                <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                    <div className="h-full bg-slate-900 dark:bg-white rounded-full transition-all duration-1000" style={{ width: `${taxesPct}%` }} />
                                </div>
                            </div>
                            
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-[9px] font-black text-slate-500 uppercase tracking-widest">
                                    <span>CMV (Custo Produto)</span>
                                    <span>{costPct.toFixed(1)}%</span>
                                </div>
                                <div className="h-2 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                    <div className="h-full bg-slate-400 dark:bg-slate-600 rounded-full transition-all duration-1000" style={{ width: `${costPct}%` }} />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex justify-between text-[9px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-500">
                                    <span>Lucro Líquido</span>
                                    <span>{marginPct.toFixed(1)}%</span>
                                </div>
                                <div className="h-2 w-full bg-emerald-50 dark:bg-emerald-500/10 rounded-full overflow-hidden">
                                    <div className="h-full bg-emerald-500 rounded-full transition-all duration-1000" style={{ width: `${marginPct}%` }} />
                                </div>
                            </div>
                        </div>
                    </div>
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
                
                // Auto-expand first channel if only one
                if (response.data.length === 1) {
                    setExpandedChannel(response.data[0].channel)
                }
            } catch (err) {
                console.error(err)
                setError(true)
            } finally {
                setLoading(false)
            }
        }

        fetchData()
    }, [sku, startDate, endDate])

    const formatCurrencyRaw = (value: number) => 
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    if (!sku || sku === "undefined") return <div className="py-8 text-center text-slate-500 text-sm font-bold uppercase tracking-widest">// SKU_NOT_FOUND</div>

    if (loading) return (
        <div className="py-12 flex flex-col items-center justify-center gap-4">
            <Loader2 className="animate-spin h-6 w-6 text-slate-900 dark:text-white" />
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading_Data...</p>
        </div>
    )

    if (error) return <div className="py-8 text-center text-rose-500 text-sm font-black uppercase tracking-widest">// ERROR_FETCHING_CHANNELS</div>

    if (!data.length) return <div className="py-8 text-center text-slate-500 text-sm font-black uppercase tracking-widest">// NO_CHANNELS_DATA</div>

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    const toggleExpand = (channelName: string) => {
        setExpandedChannel(expandedChannel === channelName ? null : channelName)
    }

    return (
        <div className="space-y-4">
            {data.map((channel) => {
                const share = (channel.total_revenue / grandTotal) * 100
                const channelNameRaw = channel.channel.replace(" ANIMO SHOP", "").trim() || 'Marketplace'
                const isExpanded = expandedChannel === channel.channel
                const margin = channel.margin_percent ?? 0
                const adsSpend = channel.ads_spend || 0
                const acos = channel.total_revenue > 0 ? (adsSpend / channel.total_revenue * 100) : 0
                const tacos = grandTotal > 0 ? (adsSpend / grandTotal * 100) : 0

                return (
                    <div key={channel.channel} className="space-y-0">
                        {/* Channel Row */}
                        <div
                            onClick={() => toggleExpand(channel.channel)}
                            className={cn(
                                "flex items-end justify-between border-b-2 border-slate-900 dark:border-white pb-2 cursor-pointer transition-opacity group mx-2 md:mx-6",
                                !isExpanded && "opacity-60 hover:opacity-100"
                            )}
                        >
                            <div className="flex text-base items-baseline gap-2">
                                <h5 className="font-black tracking-tight text-slate-900 dark:text-white uppercase">{channelNameRaw}</h5>
                                <span className="font-mono text-[9px] font-bold text-slate-400 uppercase tracking-widest">{share.toFixed(1)}% SHARE</span>
                                {isExpanded ? <ChevronDown className="h-3 w-3 text-emerald-500" /> : <ChevronRight className="h-3 w-3 text-slate-300 group-hover:text-slate-500" />}
                            </div>
                            
                            <div className="hidden md:flex items-baseline gap-6 text-right">
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Pedidos</p>
                                    <p className="font-mono font-bold text-slate-900 dark:text-white text-sm">{channel.orders_count}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Faturamento</p>
                                    <p className="font-black text-slate-900 dark:text-white tracking-tight text-[13px]">R$ {formatCurrencyRaw(channel.total_revenue)}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">ACOS</p>
                                    <p className="font-mono font-bold text-slate-900 dark:text-white text-sm">{acos.toFixed(1)}%</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">TACOS</p>
                                    <p className="font-mono font-bold text-slate-900 dark:text-white text-sm">{tacos.toFixed(1)}%</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Margem</p>
                                    <p className={cn(
                                        "font-black tracking-tight text-[13px]",
                                        margin >= 20 ? "text-emerald-500" :
                                        margin >= 15 ? "text-yellow-500" :
                                        "text-rose-500"
                                    )}>
                                        {margin.toFixed(1)}%
                                    </p>
                                </div>
                            </div>

                            {/* Mobile stats (conditionally visible) */}
                            <div className="md:hidden flex items-baseline gap-3 text-right">
                                <p className="font-black text-slate-900 dark:text-white tracking-tight text-sm">R$ {formatCurrencyRaw(channel.total_revenue)}</p>
                                <p className={cn(
                                    "font-black text-sm",
                                    margin >= 20 ? "text-emerald-500" : "text-rose-500"
                                )}>{margin.toFixed(0)}%</p>
                            </div>
                        </div>

                        {/* Expandable DRE Details */}
                        {isExpanded && (
                            <ChannelDREDetails 
                                channel={channel} 
                                marketplaceConfigs={marketplaceConfigs}
                                globalConfigs={globalConfigs}
                            />
                        )}
                    </div>
                )
            })}
            
            <p className="text-[9px] text-slate-400 pt-6 border-t border-slate-200 dark:border-slate-800 uppercase tracking-widest font-bold mx-2 md:mx-6">
                // VALORES BASEADOS EM DADOS HISTÓRICOS E CONFIGURAÇÕES VIGENTES DE MARKETPLACE.
            </p>
        </div>
    )
}
