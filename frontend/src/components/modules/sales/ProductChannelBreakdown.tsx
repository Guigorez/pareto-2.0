import React, { useEffect, useState, Fragment } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import api from "@/services/api"
import { Loader2, ChevronDown, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { useMarketplaceConfigs, useFinancialConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    startDate?: Date
    endDate?: Date
}

interface ChannelV1Props {
    channel: ProductChannelStats
    grandTotal: number
    isExpanded: boolean
    toggleExpand: () => void
    productName?: string
    imageUrl?: string | null
    marketplaceConfigs: Record<string, MarketplaceConfig>
    globalConfigs: { tax_percent: number, commission_percent: number, ads_percent: number, logistics_fixed_per_order: number, logistics_fixed_per_item: number, freight_percent: number, isLoading: boolean }
    catalogTaxCredit: number
}

function ChannelV1({ channel, grandTotal, isExpanded, toggleExpand, productName, imageUrl, marketplaceConfigs, globalConfigs, catalogTaxCredit }: ChannelV1Props) {
    const rawNameRaw = channel.channel.split(' ')[0].toUpperCase()
    const nameMap: Record<string, string> = {
        'MERCADO': 'ML',
        'MELI': 'ML',
        'AMZN': 'AMAZON',
        'SHOP': 'SHOPEE',
    }
    const rawName = nameMap[rawNameRaw] || rawNameRaw
    const mkpConfig = marketplaceConfigs[rawName] || {}

    const avgPrice = channel.items_sold > 0 ? channel.total_revenue / channel.items_sold : 0
    const resolvedComm = resolveMarketplaceCommission(avgPrice, mkpConfig, globalConfigs.commission_percent)
    const pixSubsidyPct = resolvedComm.pixSubsidyPercent
    const pixSubsidyAmount = channel.total_revenue * (pixSubsidyPct / 100)

    const commRate = resolvedComm.commissionPercent
    const displayCommission = Math.max(0, (channel.commission_amount || 0) - pixSubsidyAmount)

    const freightRate = mkpConfig.freight ?? globalConfigs.freight_percent
    const taxRate = globalConfigs.tax_percent
    const logisticsRate = (globalConfigs.logistics_fixed_per_order || 0) + (globalConfigs.logistics_fixed_per_item || 0)
    
    const taxCreditValue = catalogTaxCredit * ((channel as any).quantity || channel.orders_count || 1)
    
    const profit = (channel.total_revenue || 0) - 
                   (channel.commission_amount || 0) - 
                   (channel.freight_amount || 0) - 
                   (channel.tax_amount || 0) - 
                   (channel.logistics_amount || 0) - 
                   (channel.cost || 0) - 
                   (channel.ads_spend || 0) +
                   taxCreditValue

    const revenue = channel.total_revenue || 1
    const mktplaceCosts = (channel.commission_amount || 0) + (channel.freight_amount || 0)
    const opTaxesCosts = (channel.tax_amount || 0) + (channel.logistics_amount || 0) + (channel.ads_spend || 0)
    const ads = channel.ads_spend || 0
    const cost = channel.cost || 0
    
    // Percentages for the bar
    const mktplacePct = Math.max(0, (mktplaceCosts / revenue) * 100)
    const opTaxesPct = Math.max(0, (opTaxesCosts / revenue) * 100)
    const costPct = Math.max(0, (cost / revenue) * 100)
    const marginPct = Math.max(0, (profit / revenue) * 100)
    const realMarginPct = (profit / revenue) * 100
    const profitWithDifal = profit - (channel.difal || 0)
    const marginWithDifalPct = (profitWithDifal / revenue) * 100

    const share = grandTotal > 0 ? (channel.total_revenue / grandTotal) * 100 : 0
    const acos = channel.total_revenue > 0 ? (ads / channel.total_revenue * 100) : 0
    const tacos = grandTotal > 0 ? (ads / grandTotal * 100) : 0
    
    const formatCurrencyRaw = (value: number) => 
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    return (
        <Fragment>
            {/* Header Strip - exact same columns as product row */}
            <tr 
                onClick={toggleExpand}
                className="bg-slate-50 dark:bg-[#050505]/50 hover:bg-slate-50 dark:bg-[#050505] transition-colors cursor-pointer border-b border-slate-100 dark:border-white/[0.04]"
            >
                {/* # Column */}
                <td className="hidden md:table-cell px-6 py-3.5 align-middle w-10">
                    <div className="flex justify-center">
                        {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400 dark:text-white/40" /> : <ChevronRight className="w-4 h-4 text-slate-400 dark:text-white/40" />}
                    </div>
                </td>

                {/* Produto / SKU Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 align-middle">
                    <div className="flex items-center gap-1 md:gap-2">
                        {/* Show chevron on mobile inside the first visible column */}
                        <div className="md:hidden flex justify-center shrink-0">
                            {isExpanded ? <ChevronDown className="w-3 h-3 text-slate-400 dark:text-white/40" /> : <ChevronRight className="w-3 h-3 text-slate-400 dark:text-white/40" />}
                        </div>
                        <p className="text-[9px] md:text-sm font-bold text-slate-800 dark:text-white/90 uppercase tracking-wide truncate max-w-[70px] md:max-w-none">{rawName}</p>
                        <span className="text-[7px] md:text-[10px] font-mono text-slate-400 dark:text-white/40 whitespace-nowrap">{share.toFixed(1)}% SHARE</span>
                    </div>
                    {productName && (
                        <p className="text-[7px] md:text-[10px] font-mono text-slate-400 dark:text-white/40 mt-0.5 truncate max-w-[90px] md:max-w-[400px]">{productName}</p>
                    )}
                </td>

                {/* Volume Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono font-bold text-slate-900 dark:text-[#ededed] tabular-nums align-middle">
                    R$ {formatCurrencyRaw(channel.total_revenue)}
                </td>

                {/* Itens Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right align-middle">
                    <p className="text-[9px] md:text-sm font-mono text-slate-600 dark:text-white/60 tabular-nums leading-tight">{channel.items_sold}</p>
                    <p className="text-[7px] md:text-[10px] font-mono text-slate-400 dark:text-white/40 tabular-nums mt-0.5">{channel.orders_count} ped.</p>
                </td>

                {/* Acos Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono text-slate-600 dark:text-white/60 tabular-nums align-middle">
                    {acos.toFixed(1)}%
                </td>

                {/* Tacos Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono text-slate-600 dark:text-white/60 tabular-nums align-middle">
                    {tacos.toFixed(1)}%
                </td>

                {/* Margem Column */}
                <td className="px-0.5 md:px-4 py-2 md:py-3.5 text-right text-[9px] md:text-sm font-mono tabular-nums align-middle">
                    <div className="flex flex-col items-end leading-tight">
                        <span className={cn("font-medium", profit >= 0 ? "text-emerald-600" : "text-amber-600")}>
                            {realMarginPct.toFixed(1)}%
                        </span>
                        <span className="text-[7px] md:text-[10px] text-slate-400 dark:text-white/40 font-mono font-normal">
                            {marginWithDifalPct.toFixed(1)}% <span className="text-[6px] md:text-[8px] opacity-70">c/ DIFAL</span>
                        </span>
                    </div>
                </td>
            </tr>

            {/* Main Content Split - Visible when expanded */}
            {isExpanded && (
                <tr>
                    <td colSpan={7} className="p-0 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0a0a]">
                        <div className="flex flex-row animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Receipt Ledger */}
                    <div className="flex-[2] md:flex-[2] p-1.5 md:p-6 sm:p-8 border-r border-slate-200 dark:border-white/[0.08] min-w-0">
                        <div className="space-y-2 md:space-y-4">
                            <div className="flex justify-between text-slate-400 dark:text-white/40 text-[8px] md:text-[10px] uppercase tracking-widest pb-2 md:pb-4 border-b border-slate-100 dark:border-white/[0.04]">
                                <span>Lançamento</span>
                                <span>Valor</span>
                            </div>
                            <div className="space-y-1 md:space-y-2 font-mono text-[9px] md:text-xs">
                                <div className="flex justify-between py-1 md:py-2 text-slate-800 dark:text-white/90">
                                    <span>+ Receita Bruta</span>
                                    <span>{formatCurrencyRaw(channel.total_revenue)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Comissão <span className="text-slate-400 dark:text-white/40 text-[7px] md:text-[10px] ml-1 md:ml-2">{commRate.toFixed(1)}%</span></span>
                                    <span>{formatCurrencyRaw(displayCommission)}</span>
                                </div>
                                {pixSubsidyAmount > 0 && (
                                    <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                        <span>- Subsídio Pix <span className="text-slate-400 dark:text-white/40 text-[7px] md:text-[10px] ml-1 md:ml-2">{pixSubsidyPct.toFixed(1)}%</span></span>
                                        <span>{formatCurrencyRaw(pixSubsidyAmount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Frete</span>
                                    <span>{formatCurrencyRaw(channel.freight_amount || 0)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Custo Ads</span>
                                    <span>{formatCurrencyRaw(channel.ads_spend || 0)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Logística <span className="text-slate-400 dark:text-white/40 text-[7px] md:text-[10px] ml-1 md:ml-2">(R$)</span></span>
                                    <span>{formatCurrencyRaw(channel.logistics_amount || 0)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Custo Produto <span className="text-slate-400 dark:text-white/40 text-[7px] md:text-[10px] ml-1 md:ml-2">{costPct.toFixed(1)}%</span></span>
                                    <span>{formatCurrencyRaw(channel.cost || 0)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-slate-500 dark:text-white/50 group hover:text-slate-800 dark:text-white/90 transition-colors">
                                    <span>- Impostos <span className="text-slate-400 dark:text-white/40 text-[7px] md:text-[10px] ml-1 md:ml-2">{taxRate.toFixed(2)}%</span></span>
                                    <span>{formatCurrencyRaw(channel.tax_amount || 0)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-blue-500/80 group hover:text-blue-700 transition-colors font-medium">
                                    <span>+ Crédito ICMS</span>
                                    <span>{formatCurrencyRaw(taxCreditValue)}</span>
                                </div>
                                <div className="flex justify-between py-0.5 md:py-1.5 text-rose-500/80 group hover:text-rose-700 transition-colors font-medium">
                                    <span>- DIFAL (Visual)</span>
                                    <span>{formatCurrencyRaw(channel.difal || 0)}</span>
                                </div>
                            </div>
                            <div className="flex justify-between items-center pt-3 md:pt-6 border-t border-slate-200 dark:border-white/[0.08] mt-2 md:mt-4">
                                <span className="font-bold text-[9px] md:text-sm tracking-widest uppercase text-slate-800 dark:text-white/90">= Resultado</span>
                                <div className="flex flex-col items-end">
                                    <div className="flex items-center gap-2 md:gap-4">
                                        <span className="font-mono text-[9px] md:text-xs text-slate-500 dark:text-white/50">{realMarginPct.toFixed(1)}%</span>
                                        <span className={cn(
                                            "font-mono text-sm md:text-xl font-bold tracking-tighter",
                                            profit >= 0 ? "text-emerald-600" : "text-amber-600"
                                        )}>
                                            R$ {formatCurrencyRaw(profit)}
                                        </span>
                                    </div>
                                    <div className="text-[7px] md:text-[10px] font-mono text-slate-400 dark:text-white/40 mt-0.5">
                                        c/ DIFAL: <span className="font-medium text-slate-500 dark:text-white/60">{marginWithDifalPct.toFixed(1)}% (R$ {formatCurrencyRaw(profitWithDifal)})</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Sidebar */}
                    <div className="flex-1 relative overflow-hidden group min-h-[180px] md:min-h-[350px] bg-white dark:bg-[#0a0a0a] min-w-0">
                        {/* Background Image */}
                        {imageUrl ? (
                            <>
                                <div className="absolute inset-0 z-0 opacity-100 dark:opacity-20 [mask-image:linear-gradient(to_bottom,white_0%,white_40%,transparent_80%)] dark:[mask-image:none]">
                                    <img 
                                        src={imageUrl} 
                                        alt={productName || 'Produto'} 
                                        className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal"
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="absolute inset-0 bg-slate-50 dark:bg-[#050505] z-0" />
                        )}

                        {/* Content on top */}
                        <div className="relative z-10 p-1.5 md:p-6 sm:p-8 h-full flex flex-col justify-end min-w-0">
                            <div className="space-y-2 md:space-y-8">
                                <div>
                                    <p className="text-[6px] md:text-[10px] uppercase tracking-widest mb-0.5 md:mb-2 truncate text-slate-500 dark:text-white/50">Ticket Médio</p>
                                    <p className="font-mono text-xs md:text-2xl font-bold tracking-tighter truncate text-slate-900 dark:text-[#ededed]">R$ {formatCurrencyRaw(channel.total_revenue / (channel.orders_count || 1))}</p>
                                </div>
                                
                                <div className="space-y-1.5 md:space-y-4">
                                    <p className="text-[6px] md:text-[10px] uppercase tracking-widest truncate text-slate-500 dark:text-white/50">Distribuição da Receita</p>
                                    
                                    <div className="space-y-1 md:space-y-3">
                                        <div>
                                            <div className="flex justify-between text-[5px] md:text-[10px] mb-0.5 md:mb-1 font-mono gap-1">
                                                <span className="truncate flex-1 text-slate-500 dark:text-white/50">Custo Produto</span>
                                                <span className="text-slate-700 dark:text-white/80">{costPct.toFixed(1)}%</span>
                                            </div>
                                            <div className="w-full h-0.5 md:h-1 bg-slate-200/50 dark:bg-slate-200/20 rounded-full overflow-hidden">
                                                <div className="h-full bg-slate-400 transition-all duration-1000" style={{ width: `${costPct}%` }} />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-[5px] md:text-[10px] mb-0.5 md:mb-1 font-mono gap-1">
                                                <span className="truncate flex-1 text-slate-500 dark:text-white/50">Custo de Marketplace</span>
                                                <span className="text-slate-700 dark:text-white/80">{mktplacePct.toFixed(1)}%</span>
                                            </div>
                                            <div className="w-full h-0.5 md:h-1 bg-slate-200/50 dark:bg-slate-200/20 rounded-full overflow-hidden">
                                                <div className="h-full bg-slate-400 transition-all duration-1000" style={{ width: `${mktplacePct}%` }} />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-[5px] md:text-[10px] mb-0.5 md:mb-1 font-mono gap-1">
                                                <span className="truncate flex-1 text-slate-500 dark:text-white/50">Operação / Imposto</span>
                                                <span className="text-slate-700 dark:text-white/80">{opTaxesPct.toFixed(1)}%</span>
                                            </div>
                                            <div className="w-full h-0.5 md:h-1 bg-slate-200/50 dark:bg-slate-200/20 rounded-full overflow-hidden">
                                                <div className="h-full bg-slate-400 transition-all duration-1000" style={{ width: `${opTaxesPct}%` }} />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-[5px] md:text-[10px] mb-0.5 md:mb-1 font-mono gap-1">
                                                <span className="truncate flex-1 text-emerald-600 dark:text-emerald-500 font-bold">Margem Líquida</span>
                                                <span className="text-emerald-600 dark:text-emerald-500 font-bold">{marginPct.toFixed(1)}%</span>
                                            </div>
                                            <div className="w-full h-0.5 md:h-1 bg-emerald-100/50 dark:bg-emerald-900/20 rounded-full overflow-hidden">
                                                <div className={cn(
                                                    "h-full transition-all duration-1000",
                                                    profit >= 0 ? "bg-emerald-500" : "bg-rose-500"
                                                )} style={{ width: `${Math.abs(marginPct)}%` }} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    </div>
                </td>
            </tr>
            )}
        </Fragment>
    )
}

export function ProductChannelBreakdown({ sku, productName, startDate, endDate }: ProductChannelBreakdownProps) {
    const [data, setData] = useState<ProductChannelStats[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const [expandedChannel, setExpandedChannel] = useState<string | null>(null)

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const globalConfigs = useFinancialConfigs()
    
    // Buscar perfil do produto no inventário usando o SKU exato para garantir correspondência 1:1
    const { data: catalogData } = useProductProfileCatalog(sku, true)
    
    const catalogItem = catalogData && catalogData.length > 0 ? catalogData[0] : null
    const imageUrl = catalogItem?.image_url || null
    const catalogTaxCredit = catalogItem?.tax_credit || 0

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

    if (!sku || sku === "undefined") return <tr><td colSpan={7} className="py-8 text-center text-slate-400 dark:text-white/40 text-sm font-bold uppercase tracking-widest">{"// SKU_NOT_FOUND"}</td></tr>

    if (loading) return (
        <tr>
            <td colSpan={7} className="py-12">
                <div className="flex flex-col items-center justify-center gap-4 py-4 rounded-b-2xl">
                    <Loader2 className="animate-spin h-6 w-6 text-slate-400 dark:text-white/40" />
                    <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400 dark:text-white/40">Carregando...</p>
                </div>
            </td>
        </tr>
    )

    if (error) return <tr><td colSpan={7} className="py-8 text-center text-rose-500 text-sm font-black uppercase tracking-widest bg-slate-50 dark:bg-[#050505]/50 rounded-b-2xl">{"// ERROR_FETCHING_CHANNELS"}</td></tr>

    if (!data.length) return <tr><td colSpan={7} className="py-8 text-center text-slate-400 dark:text-white/40 text-sm font-black uppercase tracking-widest bg-slate-50 dark:bg-[#050505]/50 rounded-b-2xl">{"// NO_CHANNELS_DATA"}</td></tr>

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    return (
        <Fragment>
            {data.map((channel) => (
                <ChannelV1 
                    key={channel.channel}
                    channel={channel}
                    grandTotal={grandTotal}
                    isExpanded={expandedChannel === channel.channel}
                    toggleExpand={() => setExpandedChannel(expandedChannel === channel.channel ? null : channel.channel)}
                    productName={productName}
                    imageUrl={imageUrl}
                    catalogTaxCredit={catalogTaxCredit}
                    marketplaceConfigs={marketplaceConfigs}
                    globalConfigs={globalConfigs}
                />
            ))}
        </Fragment>
    )
}
