'use client'

import React, { useState, Fragment } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import { Loader2, ChevronDown, ChevronUp } from "lucide-react"
import { cn, formatNumber } from "@/lib/utils"
import { useMarketplaceConfigs, useFinancialConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, type MarketplaceConfig } from "@/lib/marketplace-rules"
import { useProductChannelStats } from "@/hooks/use-sales"
import { MarginBadge } from "@/components/ui/margin-badge"
import { CollapsibleRow } from "@/components/ui/collapsible-row"
import Image from "next/image"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    imageUrl?: string | null
    startDate?: Date
    endDate?: Date
    renderMode?: 'table' | 'cards'
}

interface ChannelV1Props {
    channel: ProductChannelStats
    grandTotal: number
    isExpanded: boolean
    toggleExpand: () => void
    productName?: string
    imageUrl?: string | null
    marketplaceConfigs: Record<string, MarketplaceConfig>
    globalConfigs: {
        tax_percent: number
        commission_percent: number
        ads_percent: number
        logistics_fixed_per_order: number
        logistics_fixed_per_item: number
        freight_percent: number
        isLoading: boolean
    }
    renderMode?: 'table' | 'cards'
}

function getChannelBadgeStyle(channelName: string) {
    const upper = channelName.toUpperCase()
    if (upper.includes('ML') || upper.includes('MERCADO')) {
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
    }
    if (upper.includes('SHOP')) {
        return 'bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/20'
    }
    if (upper.includes('AMAZON') || upper.includes('AMZN')) {
        return 'bg-amber-600/10 text-amber-700 dark:text-amber-400 border-amber-600/20'
    }
    if (upper.includes('MAGALU') || upper.includes('MGL')) {
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
    }
    if (upper.includes('SITE') || upper.includes('TRAY')) {
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
    }
    return 'bg-muted/50 text-foreground border-border'
}

function ChannelV1({
    channel,
    grandTotal,
    isExpanded,
    toggleExpand,
    productName,
    imageUrl,
    marketplaceConfigs,
    globalConfigs,
    renderMode = 'table',
}: ChannelV1Props) {
    const rawNameRaw = channel.channel.split(' ')[0].toUpperCase()
    const nameMap: Record<string, string> = {
        'MERCADO': 'ML',
        'MELI': 'ML',
        'AMZN': 'AMAZON',
        'SHOP': 'SHOPEE',
        'MGL': 'MAGALU',
        'SITE': 'SITE',
        'TRAY': 'SITE',
    }
    const rawName = nameMap[rawNameRaw] || rawNameRaw
    const mkpConfig = marketplaceConfigs[rawName] || {}

    const avgPrice = channel.items_sold > 0 ? channel.total_revenue / channel.items_sold : 0
    const resolvedComm = resolveMarketplaceCommission(avgPrice, mkpConfig, globalConfigs.commission_percent)
    const pixSubsidyPct = resolvedComm.pixSubsidyPercent
    const pixSubsidyAmount = channel.total_revenue * (pixSubsidyPct / 100)

    const commRate = resolvedComm.commissionPercent
    const calculatedPercentComm = channel.total_revenue * (commRate / 100)
    const rawCommAmount = channel.commission_amount || 0

    let displayCommission = calculatedPercentComm
    let fixedFeeAmount = Math.max(0, rawCommAmount - calculatedPercentComm - pixSubsidyAmount)

    // If there is no fixed fee rule and the difference is negligible, keep in displayCommission
    if (resolvedComm.fixedFee === 0 && fixedFeeAmount < 0.05) {
        displayCommission = Math.max(0, rawCommAmount - pixSubsidyAmount)
        fixedFeeAmount = 0
    }

    const taxRate = globalConfigs.tax_percent
    const taxCreditValue = channel.tax_credit || 0

    const profit =
        (channel.total_revenue || 0) -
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

    const mktplacePct = Math.max(0, (mktplaceCosts / revenue) * 100)
    const opTaxesPct = Math.max(0, (opTaxesCosts / revenue) * 100)
    const costPct = Math.max(0, (cost / revenue) * 100)
    const marginPct = Math.max(0, (profit / revenue) * 100)
    const realMarginPct = (profit / revenue) * 100

    const share = grandTotal > 0 ? (channel.total_revenue / grandTotal) * 100 : 0
    const acos = channel.total_revenue > 0 ? (ads / channel.total_revenue) * 100 : 0
    const tacos = grandTotal > 0 ? (ads / grandTotal) * 100 : 0

    const formatCurrencyRaw = (value: number) =>
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    if (renderMode === 'cards') {
        return (
            <article className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border tracking-wide uppercase",
                            getChannelBadgeStyle(rawName)
                        )}>
                            {rawName}
                        </span>
                        {productName && <p className="mt-1 truncate text-xs text-muted-foreground">{productName}</p>}
                    </div>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                        {share.toFixed(1)}% do produto
                    </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                        <span className="block text-muted-foreground">Faturamento</span>
                        <span className="font-semibold tabular-nums text-foreground">R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                    </div>
                    <div>
                        <span className="block text-muted-foreground">Itens</span>
                        <span className="font-semibold tabular-nums text-foreground">{channel.items_sold}</span>
                        <span className="ml-1 text-muted-foreground">({channel.orders_count} ped.)</span>
                    </div>
                    <div>
                        <span className="block text-muted-foreground">ACOS / TACOS</span>
                        <span className="font-medium tabular-nums text-foreground">
                            {acos > 0 ? `${acos.toFixed(1)}%` : '—'} / {tacos > 0 ? `${tacos.toFixed(1)}%` : '—'}
                        </span>
                    </div>
                    <div>
                        <span className="block text-muted-foreground">Margem líquida</span>
                        <span className={cn("font-semibold tabular-nums", profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            {realMarginPct.toFixed(1)}%
                        </span>
                    </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
                    <div className="flex items-center justify-between gap-3 text-muted-foreground">
                        <span>Custos de marketplace</span>
                        <span className="tabular-nums font-mono">R$ {formatCurrencyRaw(mktplaceCosts)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-muted-foreground">
                        <span>Operação e impostos</span>
                        <span className="tabular-nums font-mono">R$ {formatCurrencyRaw(opTaxesCosts)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-muted-foreground">
                        <span>Custo do produto</span>
                        <span className="tabular-nums font-mono">R$ {formatCurrencyRaw(cost)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-t border-border pt-2 font-semibold text-foreground">
                        <span>Resultado</span>
                        <span className="tabular-nums font-mono">R$ {formatCurrencyRaw(profit)}</span>
                    </div>
                </div>
            </article>
        )
    }

    return (
        <Fragment>
            <tr
                onClick={toggleExpand}
                className={cn(
                    "border-b border-border hover:bg-muted/30 transition-colors cursor-pointer group/channel bg-muted/10 animate-in fade-in-50 duration-200",
                    isExpanded && "bg-muted/20"
                )}
            >
                {/* Canal */}
                <td className="px-6 py-2.5 text-left">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={(e) => {
                                e.stopPropagation()
                                toggleExpand()
                            }}
                            className={cn(
                                "w-6 h-6 rounded-md border border-border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                                isExpanded
                                    ? "bg-muted text-foreground"
                                    : "bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                            )}
                            title={isExpanded ? "Recolher detalhes" : "Expandir detalhes"}
                        >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border tracking-wide uppercase",
                            getChannelBadgeStyle(rawName)
                        )}>
                            {rawName}
                        </span>
                        <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                            {share.toFixed(1)}% SHARE
                        </span>
                    </div>
                </td>

                {/* Faturamento */}
                <td className="px-4 py-2.5 text-left font-bold text-xs text-foreground font-mono tabular-nums">
                    R$ {formatCurrencyRaw(channel.total_revenue)}
                </td>

                {/* Itens */}
                <td className="px-4 py-2.5 text-left">
                    <p className="text-xs font-mono font-medium text-foreground tabular-nums">{formatNumber(channel.items_sold)}</p>
                    <p className="text-[10px] font-mono text-muted-foreground tabular-nums">{formatNumber(channel.orders_count)} ped.</p>
                </td>

                {/* ACOS */}
                <td className="px-4 py-2.5 text-left text-xs font-mono text-muted-foreground tabular-nums">
                    {acos > 0 ? `${acos.toFixed(1)}%` : '—'}
                </td>

                {/* TACOS */}
                <td className="px-4 py-2.5 text-left text-xs font-mono text-muted-foreground tabular-nums">
                    {tacos > 0 ? `${tacos.toFixed(1)}%` : '—'}
                </td>

                {/* Margem Líquida */}
                <td className="px-6 py-2.5 text-left">
                    <MarginBadge value={realMarginPct} />
                </td>
            </tr>

            {/* DRE Ledger - Expanded with smooth CollapsibleRow */}
            <CollapsibleRow
                isExpanded={isExpanded}
                colSpan={6}
                className="border-b border-border bg-card"
                tdClassName="p-3 sm:p-5 bg-muted/5"
            >
                <div className="border border-border rounded-lg overflow-hidden bg-card">
                    <div className="flex flex-col md:flex-row">
                        {/* Receipt Ledger */}
                                <div className="flex-[2] p-4 md:p-6 border-r border-border min-w-0 bg-card">
                                    <div className="space-y-3">
                                        <div className="flex justify-between text-muted-foreground text-[10px] uppercase tracking-widest pb-2 border-b border-border">
                                            <span>Lançamento</span>
                                            <span>Valor</span>
                                        </div>
                                        <div className="space-y-1.5 font-mono text-xs">
                                            <div className="flex justify-between py-1 text-foreground font-medium">
                                                <span>+ Receita Bruta</span>
                                                <span>R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Comissão <span className="text-[10px] opacity-75 ml-1">{commRate.toFixed(1)}%</span></span>
                                                <span>R$ {formatCurrencyRaw(displayCommission)}</span>
                                            </div>
                                            {fixedFeeAmount > 0 && (
                                                <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                    <span>- Taxa Fixa Canal</span>
                                                    <span>R$ {formatCurrencyRaw(fixedFeeAmount)}</span>
                                                </div>
                                            )}
                                            {pixSubsidyAmount > 0 && (
                                                <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                    <span>- Cupom / Subsídio <span className="text-[10px] opacity-75 ml-1">{pixSubsidyPct.toFixed(1)}%</span></span>
                                                    <span>R$ {formatCurrencyRaw(pixSubsidyAmount)}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Frete</span>
                                                <span>R$ {formatCurrencyRaw(channel.freight_amount || 0)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Custo Ads</span>
                                                <span>R$ {formatCurrencyRaw(channel.ads_spend || 0)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Logística <span className="text-[10px] opacity-75 ml-1">(R$)</span></span>
                                                <span>R$ {formatCurrencyRaw(channel.logistics_amount || 0)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Custo Produto <span className="text-[10px] opacity-75 ml-1">{costPct.toFixed(1)}%</span></span>
                                                <span>R$ {formatCurrencyRaw(channel.cost || 0)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-muted-foreground hover:text-foreground transition-colors">
                                                <span>- Impostos <span className="text-[10px] opacity-75 ml-1">{taxRate.toFixed(2)}%</span></span>
                                                <span>R$ {formatCurrencyRaw(channel.tax_amount || 0)}</span>
                                            </div>
                                            <div className="flex justify-between py-0.5 text-blue-600 dark:text-blue-400 font-medium hover:opacity-90 transition-opacity">
                                                <span>+ Crédito ICMS</span>
                                                <span>R$ {formatCurrencyRaw(taxCreditValue)}</span>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center pt-3 border-t border-border mt-3">
                                            <span className="font-bold text-xs uppercase tracking-wider text-foreground">= Resultado</span>
                                            <div className="flex items-center gap-3">
                                                <span className="font-mono text-xs text-muted-foreground">{realMarginPct.toFixed(1)}%</span>
                                                <span className={cn(
                                                    "font-mono text-base font-bold tracking-tight",
                                                    profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                                )}>
                                                    R$ {formatCurrencyRaw(profit)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Right Sidebar */}
                                <div className="flex-1 relative overflow-hidden bg-muted/20 min-h-[220px] p-4 md:p-6 flex flex-col justify-between min-w-0">
                                    {imageUrl && (
                                        <div className="absolute inset-0 z-0 opacity-10 dark:opacity-5 pointer-events-none">
                                            <Image
                                                src={imageUrl}
                                                alt={productName || 'Produto'}
                                                fill
                                                sizes="(min-width: 768px) 30vw, 100vw"
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                    )}

                                    <div className="relative z-10">
                                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Ticket Médio</p>
                                        <p className="font-mono text-xl font-bold tracking-tight text-foreground">
                                            R$ {formatCurrencyRaw(channel.total_revenue / (channel.orders_count || 1))}
                                        </p>
                                    </div>

                                    <div className="relative z-10 space-y-3 mt-4">
                                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Distribuição da Receita</p>

                                        <div className="space-y-2 text-xs font-mono">
                                            <div>
                                                <div className="flex justify-between text-[11px] mb-1">
                                                    <span className="text-muted-foreground">Custo Produto</span>
                                                    <span className="text-foreground font-medium">{costPct.toFixed(1)}%</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                                                    <div className="h-full bg-muted-foreground/60 transition-all duration-500" style={{ width: `${costPct}%` }} />
                                                </div>
                                            </div>
                                            <div>
                                                <div className="flex justify-between text-[11px] mb-1">
                                                    <span className="text-muted-foreground">Custo Marketplace</span>
                                                    <span className="text-foreground font-medium">{mktplacePct.toFixed(1)}%</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                                                    <div className="h-full bg-muted-foreground/60 transition-all duration-500" style={{ width: `${mktplacePct}%` }} />
                                                </div>
                                            </div>
                                            <div>
                                                <div className="flex justify-between text-[11px] mb-1">
                                                    <span className="text-muted-foreground">Operação / Imposto</span>
                                                    <span className="text-foreground font-medium">{opTaxesPct.toFixed(1)}%</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                                                    <div className="h-full bg-muted-foreground/60 transition-all duration-500" style={{ width: `${opTaxesPct}%` }} />
                                                </div>
                                            </div>
                                            <div>
                                                <div className="flex justify-between text-[11px] mb-1 font-semibold">
                                                    <span className={profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>Margem Líquida</span>
                                                    <span className={profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>{realMarginPct.toFixed(1)}%</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                                                    <div className={cn(
                                                        "h-full transition-all duration-500",
                                                        profit >= 0 ? "bg-emerald-500" : "bg-rose-500"
                                                    )} style={{ width: `${Math.min(100, Math.max(0, Math.abs(realMarginPct)))}%` }} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
            </CollapsibleRow>
        </Fragment>
    )
}

export function ProductChannelBreakdown({
    sku,
    productName,
    imageUrl,
    startDate,
    endDate,
    renderMode = 'table',
}: ProductChannelBreakdownProps) {
    const [expandedChannel, setExpandedChannel] = useState<string | null>(null)

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const globalConfigs = useFinancialConfigs()
    const { data = [], isLoading, isError } = useProductChannelStats(sku, startDate, endDate)

    const renderMessage = (message: string, tone = 'text-muted-foreground') =>
        renderMode === 'cards' ? (
            <div className={`rounded-xl border border-border bg-card px-4 py-8 text-center text-sm font-medium ${tone}`}>
                {message}
            </div>
        ) : (
            <tr className="border-b border-border bg-muted/10">
                <td colSpan={6} className={`py-6 text-center text-xs font-medium ${tone}`}>
                    {message}
                </td>
            </tr>
        )

    if (!sku || sku === "undefined") return renderMessage('Nenhum canal encontrado.')

    if (isLoading) {
        return renderMode === 'cards' ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-10 text-sm text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
                <p>Carregando canais...</p>
            </div>
        ) : (
            <tr className="border-b border-border bg-muted/10">
                <td colSpan={6} className="py-6">
                    <div className="flex items-center justify-center gap-2">
                        <Loader2 className="animate-spin h-4 w-4 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">Carregando canais...</span>
                    </div>
                </td>
            </tr>
        )
    }

    if (isError) return renderMessage('Erro ao carregar dados dos canais.', 'text-rose-500')

    if (!data.length) return renderMessage('Nenhum canal com vendas no período.')

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    if (renderMode === 'cards') {
        return (
            <div className="space-y-3">
                {data.map((channel) => (
                    <ChannelV1
                        key={channel.channel}
                        channel={channel}
                        grandTotal={grandTotal}
                        isExpanded={expandedChannel === channel.channel}
                        toggleExpand={() =>
                            setExpandedChannel(expandedChannel === channel.channel ? null : channel.channel)
                        }
                        productName={productName}
                        imageUrl={imageUrl}
                        marketplaceConfigs={marketplaceConfigs}
                        globalConfigs={globalConfigs}
                        renderMode="cards"
                    />
                ))}
            </div>
        )
    }

    return (
        <Fragment>
            {data.map((channel) => (
                <ChannelV1
                    key={channel.channel}
                    channel={channel}
                    grandTotal={grandTotal}
                    isExpanded={expandedChannel === channel.channel}
                    toggleExpand={() =>
                        setExpandedChannel(expandedChannel === channel.channel ? null : channel.channel)
                    }
                    productName={productName}
                    imageUrl={imageUrl}
                    marketplaceConfigs={marketplaceConfigs}
                    globalConfigs={globalConfigs}
                    renderMode="table"
                />
            ))}
        </Fragment>
    )
}
