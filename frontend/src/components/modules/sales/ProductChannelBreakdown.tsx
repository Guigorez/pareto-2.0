'use client'
import { BareButton } from "@/components/ui/button"

import { TableCell, TableRow } from "@/components/ui/table"
import React, { useState, Fragment } from "react"
import { ProductChannelStats } from "@/types/dashboard"
import Link from "next/link"
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react"
import { cn, formatNumber } from "@/lib/utils"
import { useMarketplaceConfigs, useFinancialConfigs } from "@/hooks/use-app-config"
import {
    normalizeMarketplaceKey,
    resolveEffectiveTaxPercent,
    resolveMarketplaceCommission,
    type MarketplaceConfig,
} from "@/lib/marketplace-rules"
import { useProductChannelStats } from "@/hooks/use-sales"
import { Badge } from "@/components/ui/badge"
import { MarginBadge } from "@/components/ui/margin-badge"
import { CollapsibleRow } from "@/components/ui/collapsible-row"
import { Spinner } from "@/components/ui/spinner"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"
import { calculateAverageTicket } from "@/lib/sales-metrics"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    startDate?: Date
    endDate?: Date
    renderMode?: 'table' | 'cards'
    selectedChannels?: string[]
}

interface ChannelV1Props {
    channel: ProductChannelStats
    grandTotal: number
    isExpanded: boolean
    toggleExpand: () => void
    productName?: string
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
    marketplaceConfigs,
    globalConfigs,
    renderMode = 'table',
}: ChannelV1Props) {
    const [showDRE, setShowDRE] = useState(false)
    const rawName = normalizeMarketplaceKey(channel.channel)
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

    const taxRate =
        (channel.total_revenue || 0) > 0 && (channel.tax_amount ?? 0) > 0
            ? ((channel.tax_amount || 0) / channel.total_revenue) * 100
            : resolveEffectiveTaxPercent(globalConfigs.tax_percent, rawName, marketplaceConfigs)
    const taxCreditValue = channel.tax_credit || 0
    const erpSubsidyValue = channel.erp_subsidy_amount || 0

    const profit =
        (channel.total_revenue || 0) -
        (channel.commission_amount || 0) +
        erpSubsidyValue -
        (channel.freight_amount || 0) -
        (channel.tax_amount || 0) -
        (channel.logistics_amount || 0) -
        (channel.cost || 0) -
        (channel.ads_spend || 0) +
        taxCreditValue

    const revenue = channel.total_revenue || 1
    const mktplaceCosts = Math.max(0, (channel.commission_amount || 0) + (channel.freight_amount || 0) - erpSubsidyValue)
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
            <article className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                            getChannelBadgeStyle(rawName)
                        )}>
                            {rawName}
                        </span>
                        {productName && <p className="mt-1 truncate text-xs text-muted-foreground">{productName}</p>}
                    </div>
                    <Badge variant="zinc" size="xs" className="font-mono tabular-nums shrink-0">
                        {share.toFixed(1)}% do produto
                    </Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-zinc-50/70 dark:bg-zinc-900/40 p-3 rounded-lg border border-zinc-200/60 dark:border-zinc-800/60">
                    <div>
                        <span className="block text-[11px] text-muted-foreground">Faturamento</span>
                        <span className="font-semibold tabular-nums text-foreground">R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                    </div>
                    <div>
                        <span className="block text-[11px] text-muted-foreground">Itens</span>
                        <span className="font-semibold tabular-nums text-foreground">{channel.items_sold}</span>
                        <span className="ml-1 text-[11px] text-muted-foreground">({channel.orders_count} ped.)</span>
                    </div>
                    <div>
                        <span className="block text-[11px] text-muted-foreground">Ticket médio</span>
                        <span className="font-semibold tabular-nums text-foreground">R$ {formatCurrencyRaw(calculateAverageTicket(channel.total_revenue, channel.orders_count))}</span>
                    </div>
                    <div>
                        <span className="block text-[11px] text-muted-foreground">ACOS / TACOS</span>
                        <span className="font-medium tabular-nums text-foreground">
                            {acos > 0 ? `${acos.toFixed(1)}%` : '0,0%'} / {tacos > 0 ? `${tacos.toFixed(1)}%` : '0,0%'}
                        </span>
                    </div>
                    <div>
                        <span className="block text-[11px] text-muted-foreground">Margem líquida</span>
                        <span className={cn("font-semibold tabular-nums", profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            {realMarginPct.toFixed(1)}%
                        </span>
                    </div>
                </div>

                <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs">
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
                        <span>Resultado líquido</span>
                        <span className={cn("tabular-nums font-mono", profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            R$ {formatCurrencyRaw(profit)}
                        </span>
                    </div>
                </div>

                <BareButton
                    type="button"
                    onClick={() => setShowDRE((prev) => !prev)}
                    className="mt-3 w-full py-1.5 px-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800 text-xs font-medium bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                    <span>{showDRE ? "Ocultar DRE detalhado" : "Ver DRE detalhado deste canal"}</span>
                    {showDRE ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </BareButton>

                {showDRE && (
                    <div className="mt-3 p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/30 text-xs space-y-1.5 font-mono tabular-nums animate-in fade-in-50 duration-200">
                        <div className="flex justify-between py-1 text-foreground font-semibold border-b border-border/70 pb-1.5">
                            <span>+ Receita Bruta</span>
                            <span>R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-muted-foreground">
                            <span>- Comissão ({commRate.toFixed(1)}%)</span>
                            <span>R$ {formatCurrencyRaw(displayCommission)}</span>
                        </div>
                        {fixedFeeAmount > 0 && (
                            <div className="flex justify-between py-0.5 text-muted-foreground">
                                <span>- Taxa Fixa Canal</span>
                                <span>R$ {formatCurrencyRaw(fixedFeeAmount)}</span>
                            </div>
                        )}
                        {pixSubsidyAmount > 0 && (
                            <div className="flex justify-between py-0.5 text-muted-foreground">
                                <span>- Afiliados ({pixSubsidyPct.toFixed(1)}%)</span>
                                <span>R$ {formatCurrencyRaw(pixSubsidyAmount)}</span>
                            </div>
                        )}
                        {erpSubsidyValue > 0 && (
                            <div className="flex justify-between py-0.5 text-emerald-600 dark:text-emerald-400 font-medium">
                                <span>+ Ajuste Subsídio ERP</span>
                                <span>R$ {formatCurrencyRaw(erpSubsidyValue)}</span>
                            </div>
                        )}
                        <div className="flex justify-between py-0.5 text-muted-foreground">
                            <span>- Frete</span>
                            <span>R$ {formatCurrencyRaw(channel.freight_amount || 0)}</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-muted-foreground">
                            <span>- Custo Ads</span>
                            <span>R$ {formatCurrencyRaw(channel.ads_spend || 0)}</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-muted-foreground">
                            <span>- Custo Produto ({costPct.toFixed(1)}%)</span>
                            <span>R$ {formatCurrencyRaw(channel.cost || 0)}</span>
                        </div>
                        <div className="flex justify-between py-0.5 text-muted-foreground">
                            <span>- Impostos ({taxRate.toFixed(2)}%)</span>
                            <span>R$ {formatCurrencyRaw(channel.tax_amount || 0)}</span>
                        </div>
                        {taxCreditValue > 0 && (
                            <div className="flex justify-between py-0.5 text-indigo-600 dark:text-indigo-400 font-medium">
                                <span>+ Crédito ICMS</span>
                                <span>R$ {formatCurrencyRaw(taxCreditValue)}</span>
                            </div>
                        )}
                        <div className="flex justify-between items-center pt-2 border-t border-border mt-2 font-semibold">
                            <span className="text-foreground">= Resultado</span>
                            <span className={cn(profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                                {realMarginPct.toFixed(1)}% (R$ {formatCurrencyRaw(profit)})
                            </span>
                        </div>
                    </div>
                )}

                <div className="mt-3 pt-2.5 border-t border-border/70 flex items-center justify-between">
                    <Link
                        href="/marketing"
                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                    >
                        <span>Campanhas deste canal em Marketing</span>
                        <ExternalLink className="size-3" />
                    </Link>
                </div>
            </article>
        )
    }

    return (
        <Fragment>
            <TableRow
                onClick={toggleExpand}
                className={cn(
                    "border-b border-border hover:bg-muted/30 transition-colors cursor-pointer group/channel bg-muted/10 animate-in fade-in-50 duration-200",
                    isExpanded && "bg-muted/20"
                )}
            >
                {/* Canal */}
                <TableCell className="px-6 py-2.5 text-left">
                    <div className="flex items-center gap-3">
                        <BareButton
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
                        </BareButton>
                        <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                            getChannelBadgeStyle(rawName)
                        )}>
                            {rawName}
                        </span>
                        <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                            {share.toFixed(1)}% share
                        </span>
                    </div>
                </TableCell>

                {/* Faturamento */}
                <TableCell className="px-4 py-2.5 text-right font-bold text-xs text-foreground font-mono tabular-nums">
                    R$ {formatCurrencyRaw(channel.total_revenue)}
                </TableCell>

                {/* Ticket médio */}
                <TableCell className="px-4 py-2.5 text-right text-xs font-mono text-foreground tabular-nums">
                    R$ {formatCurrencyRaw(calculateAverageTicket(channel.total_revenue, channel.orders_count))}
                </TableCell>

                {/* Itens */}
                <TableCell className="px-4 py-2.5 text-left">
                    <p className="text-xs font-mono font-medium text-foreground tabular-nums">{formatNumber(channel.items_sold)}</p>
                    <p className="text-[10px] font-mono text-muted-foreground tabular-nums">{formatNumber(channel.orders_count)} ped.</p>
                </TableCell>

                {/* ACOS */}
                <TableCell className="px-4 py-2.5 text-left text-xs font-mono text-muted-foreground tabular-nums">
                    {acos > 0 ? `${acos.toFixed(1)}%` : '—'}
                </TableCell>

                {/* TACOS */}
                <TableCell className="px-4 py-2.5 text-left text-xs font-mono text-muted-foreground tabular-nums">
                    {tacos > 0 ? `${tacos.toFixed(1)}%` : '—'}
                </TableCell>

                {/* Margem Líquida */}
                <TableCell className="px-3 py-2.5 text-left">
                    <MarginBadge value={realMarginPct} />
                </TableCell>
            </TableRow>

            {/* DRE Ledger - Expanded with smooth CollapsibleRow */}
            <CollapsibleRow
                isExpanded={isExpanded}
                colSpan={7}
                className={cn(styles.breakdownRow, "border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]")}
            >
                <div className="flex flex-col xl:flex-row gap-0 xl:gap-4 p-4 md:p-6 bg-zinc-50/30 dark:bg-zinc-900/10">
                        {/* Receipt Ledger */}
                                <div className="card-surface-elevated flex-[2] p-4 md:p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 min-w-0 bg-white dark:bg-[#131316]">
                                    <div className="space-y-3">
                                        <div className="flex justify-between text-zinc-500 dark:text-zinc-400 text-[11px] font-medium pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
                                            <span>Lançamento</span>
                                            <span>Valor</span>
                                        </div>
                                        <div className="space-y-1.5 font-mono tabular-nums text-xs">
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
                                                    <span>- Afiliados <span className="text-[10px] opacity-75 ml-1">{pixSubsidyPct.toFixed(1)}%</span></span>
                                                    <span>R$ {formatCurrencyRaw(pixSubsidyAmount)}</span>
                                                </div>
                                            )}
                                            {erpSubsidyValue > 0 && (
                                                <div className="flex justify-between py-0.5 text-emerald-600 dark:text-emerald-400 font-medium hover:opacity-90 transition-opacity">
                                                    <span>+ Ajuste Subsídio ERP</span>
                                                    <span>R$ {formatCurrencyRaw(erpSubsidyValue)}</span>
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
                                            <div className="flex justify-between py-0.5 text-indigo-600 dark:text-indigo-400 font-medium hover:opacity-90 transition-opacity">
                                                <span>+ Crédito ICMS</span>
                                                <span>R$ {formatCurrencyRaw(taxCreditValue)}</span>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-3">
                                            <span className="font-semibold text-xs text-foreground">= Resultado</span>
                                            <div className="flex items-center gap-3">
                                                <span className="font-mono tabular-nums text-xs text-muted-foreground">{realMarginPct.toFixed(1)}%</span>
                                                <span className={cn(
                                                    "font-mono tabular-nums text-base font-semibold tracking-tight",
                                                    profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                                )}>
                                                    R$ {formatCurrencyRaw(profit)}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="mt-4 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                                            <Link
                                                href="/marketing"
                                                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-medium"
                                            >
                                                <span>Analisar campanhas de Ads deste canal em Marketing</span>
                                                <ExternalLink className="size-3" />
                                            </Link>
                                        </div>
                                    </div>
                                </div>

                                {/* Right Sidebar */}
                                <div className="card-surface-elevated flex-1 mt-4 xl:mt-0 bg-zinc-50/50 dark:bg-[#18181b] min-h-[220px] p-4 md:p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 flex flex-col justify-between min-w-0">
                                    <div className="relative z-10">
                                        <p className="text-xs font-medium text-muted-foreground mb-1">Ticket Médio</p>
                                        <p className="font-mono tabular-nums text-xl font-semibold tracking-tight text-foreground">
                                            R$ {formatCurrencyRaw(calculateAverageTicket(channel.total_revenue, channel.orders_count))}
                                        </p>
                                    </div>

                                    <div className="relative z-10 space-y-3 mt-4">
                                        <p className="text-xs font-medium text-muted-foreground">Distribuição da Receita</p>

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
            </CollapsibleRow>
        </Fragment>
    )
}

export function ProductChannelBreakdown({
    sku,
    productName,
    startDate,
    endDate,
    renderMode = 'table',
    selectedChannels,
}: ProductChannelBreakdownProps) {
    const [expandedChannel, setExpandedChannel] = useState<string | null>(null)
    const [showAllChannels, setShowAllChannels] = useState(false)

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const globalConfigs = useFinancialConfigs()
    const { data = [], isLoading, isError } = useProductChannelStats(sku, startDate, endDate)

    const renderMessage = (message: string, tone = 'text-muted-foreground') =>
        renderMode === 'cards' ? (
            <div className={`rounded-xl border border-border bg-card px-4 py-8 text-center text-sm font-medium ${tone} card-surface-elevated`}>
                {message}
            </div>
        ) : (
            <TableRow className="border-b border-border bg-muted/10">
                <TableCell colSpan={7} className={`py-6 text-center text-xs font-medium ${tone}`}>
                    {message}
                </TableCell>
            </TableRow>
        )

    if (!sku || sku === "undefined") return renderMessage('Nenhum canal encontrado.')

    if (isLoading) {
        return renderMode === 'cards' ? (
            <div className="card-surface-elevated flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] py-10 text-sm text-muted-foreground">
                <Spinner size="md" variant="primary" />
                <p>Carregando canais...</p>
            </div>
        ) : (
            <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/20">
                <TableCell colSpan={7} className="py-6">
                    <div className="flex items-center justify-center gap-2">
                        <Spinner size="sm" variant="primary" />
                        <span className="text-xs text-muted-foreground">Carregando canais...</span>
                    </div>
                </TableCell>
            </TableRow>
        )
    }

    if (isError) return renderMessage('Erro ao carregar dados dos canais.', 'text-rose-500')

    if (!data.length) return renderMessage('Nenhum canal com vendas no período.')

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    const normalizedSelected = (selectedChannels || []).map((ch) => ch.trim().toUpperCase()).filter(Boolean)
    const hasChannelFilter = normalizedSelected.length > 0
    const filteredChannels = hasChannelFilter && !showAllChannels
        ? (() => {
            const matches = data.filter((c) =>
                normalizedSelected.some((sel) => c.channel.trim().toUpperCase().includes(sel) || sel.includes(c.channel.trim().toUpperCase()))
            )
            return matches.length > 0 ? matches : data
        })()
        : data
    const isDisplayingFiltered = hasChannelFilter && !showAllChannels && filteredChannels.length < data.length

    if (renderMode === 'cards') {
        return (
            <div className="space-y-3">
                {hasChannelFilter && (
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-xs">
                        <span className="text-muted-foreground">
                            Canal filtrado: <strong className="text-foreground">{selectedChannels?.join(", ")}</strong>
                            {isDisplayingFiltered && ` (${filteredChannels.length} de ${data.length})`}
                        </span>
                        <BareButton
                            type="button"
                            onClick={() => setShowAllChannels((prev) => !prev)}
                            className="font-medium text-primary hover:underline cursor-pointer"
                        >
                            {showAllChannels ? "Restringir ao canal ativo" : "Ver todos os canais"}
                        </BareButton>
                    </div>
                )}
                {filteredChannels.map((channel) => (
                    <ChannelV1
                        key={channel.channel}
                        channel={channel}
                        grandTotal={grandTotal}
                        isExpanded={expandedChannel === channel.channel}
                        toggleExpand={() =>
                            setExpandedChannel(expandedChannel === channel.channel ? null : channel.channel)
                        }
                        productName={productName}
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
            {hasChannelFilter && (
                <TableRow className="border-b border-border bg-muted/20">
                    <TableCell colSpan={7} className="py-2 px-4 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">
                                Canal filtrado: <strong className="text-foreground">{selectedChannels?.join(", ")}</strong>
                                {isDisplayingFiltered && ` (${filteredChannels.length} de ${data.length})`}
                            </span>
                            <BareButton
                                type="button"
                                onClick={() => setShowAllChannels((prev) => !prev)}
                                className="font-medium text-primary hover:underline cursor-pointer"
                            >
                                {showAllChannels ? "Restringir ao canal ativo" : "Ver todos os canais"}
                            </BareButton>
                        </div>
                    </TableCell>
                </TableRow>
            )}
            {filteredChannels.map((channel) => (
                <ChannelV1
                    key={channel.channel}
                    channel={channel}
                    grandTotal={grandTotal}
                    isExpanded={expandedChannel === channel.channel}
                    toggleExpand={() =>
                        setExpandedChannel(expandedChannel === channel.channel ? null : channel.channel)
                    }
                    productName={productName}
                    marketplaceConfigs={marketplaceConfigs}
                    globalConfigs={globalConfigs}
                    renderMode="table"
                />
            ))}
        </Fragment>
    )
}
