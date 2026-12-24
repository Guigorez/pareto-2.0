'use client'
import { BareButton } from "@/components/ui/button"

import { TableCell, TableRow } from "@/components/ui/table"
import React, { useState, Fragment, useMemo } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ProductChannelStats } from "@/types/dashboard"
import Link from "next/link"
import { ChevronDown, ExternalLink } from "lucide-react"
import { cn, formatNumber } from "@/lib/utils"
import { useMarketplaceConfigs, useFinancialConfigs } from "@/hooks/use-app-config"
import {
    normalizeMarketplaceKey,
    resolveEffectiveTaxPercent,
    resolveMarketplaceCommission,
    type MarketplaceConfig,
} from "@/lib/marketplace-rules"
import { useProductChannelStats } from "@/hooks/use-sales"
import { Spinner } from "@/components/ui/spinner"
import styles from "@/features/sales-dashboard/sales-dashboard.module.css"
import motionStyles from "./SalesEditorial.module.css"
import { calculateAveragePricePerItem, calculateAverageTicket } from "@/lib/sales-metrics"

interface ProductChannelBreakdownProps {
    sku: string
    productName?: string
    startDate?: Date
    endDate?: Date
    renderMode?: 'table' | 'cards'
    selectedChannels?: string[]
    /** Número de colunas da tabela pai (8 na tabela editorial de produtos). */
    colSpan?: number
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
    colSpan: number
    rowIndex?: number
}

const currencyTwoFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

const pct1Formatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
})

const pct2Formatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

/** Curva e duração compartilhadas pela abertura/fechamento do painel do canal. */
const PANEL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const PANEL_TRANSITION = { duration: 0.32, ease: PANEL_EASE }

/** Percentual no padrão brasileiro: "59,3%" / "8,52%". */
function formatPct(value: number, digits = 1) {
    const formatter = digits === 2 ? pct2Formatter : pct1Formatter
    return `${formatter.format(value)}%`
}

function formatCurrencyRaw(value: number) {
    return currencyTwoFormatter.format(value)
}

/** Limita a largura de uma barra de composição ao intervalo 0–100. */
function barWidth(percent: number) {
    return Math.min(100, Math.max(0, percent))
}

/** Mesma faixa visual do chip de margem da tabela editorial de produtos. */
function marginChipTone(value: number) {
    if (value >= 15) return styles.channelMarginHigh
    if (value > 0) return styles.channelMarginMid
    return styles.channelMarginLow
}

function LedgerLine({
    label,
    rate,
    value,
    credit = false,
}: {
    label: string
    rate?: string
    value: string
    credit?: boolean
}) {
    return (
        <div className={styles.ledgerLine}>
            <span className={styles.ledgerLabel}>
                {label}
                {rate ? <span className={styles.ledgerRate}>{rate}</span> : null}
            </span>
            <span className={cn(styles.ledgerValue, credit && styles.ledgerCredit)}>{value}</span>
        </div>
    )
}

function DistributionRow({
    name,
    value,
    percent,
    width,
    tone,
    emphasis = false,
    index = 0,
}: {
    name: string
    value: string
    percent: string
    width: number
    tone: string
    emphasis?: boolean
    index?: number
}) {
    return (
        <div
            className={cn(styles.distRow, tone, emphasis && styles.distEmphasis, motionStyles.distRowEnter)}
            style={{ "--dist-index": index } as React.CSSProperties}
        >
            <div className={styles.distTop}>
                <span className={styles.distName}>
                    <i className={styles.distDot} aria-hidden="true" />
                    {name}
                </span>
                <span className={styles.distValue}>{value}</span>
                <span className={styles.distShare}>{percent}</span>
            </div>
            <div className={styles.distTrack}>
                <span
                    className={cn(styles.distFill, motionStyles.distFillEnter)}
                    style={{ width: `${barWidth(width)}%` }}
                />
            </div>
        </div>
    )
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
    colSpan,
    rowIndex = 0,
}: ChannelV1Props) {
    const [showDRE, setShowDRE] = useState(false)
    const shouldReduceMotion = useReducedMotion()
    const rawName = normalizeMarketplaceKey(channel.channel)
    const mkpConfig = marketplaceConfigs[rawName] || {}

    const avgPrice = channel.items_sold > 0 ? channel.total_revenue / channel.items_sold : 0
    const averageTicket = calculateAverageTicket(channel.total_revenue, channel.orders_count)
    const averagePricePerItem = calculateAveragePricePerItem(channel.total_revenue, channel.items_sold)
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

    const revenue = channel.total_revenue > 0 ? channel.total_revenue : 0
    const pctOfRevenue = (value: number) => (revenue > 0 ? (value / revenue) * 100 : 0)
    const mktplaceCosts = Math.max(0, (channel.commission_amount || 0) + (channel.freight_amount || 0) - erpSubsidyValue)
    const opTaxesCosts = (channel.tax_amount || 0) + (channel.logistics_amount || 0) + (channel.ads_spend || 0)
    const ads = channel.ads_spend || 0
    const cost = channel.cost || 0

    const mktplacePct = Math.max(0, pctOfRevenue(mktplaceCosts))
    const opTaxesPct = Math.max(0, pctOfRevenue(opTaxesCosts))
    const costPct = Math.max(0, pctOfRevenue(cost))
    const realMarginPct = pctOfRevenue(profit)

    const share = grandTotal > 0 ? (channel.total_revenue / grandTotal) * 100 : 0
    const acos = channel.total_revenue > 0 ? (ads / channel.total_revenue) * 100 : 0
    const tacos = grandTotal > 0 ? (ads / grandTotal) * 100 : 0

    if (renderMode === 'cards') {
        const profitTone = profit >= 0 ? styles.channelCardPositive : styles.channelCardNegative
        return (
            <article
                className={cn(
                    styles.channelCard,
                    motionStyles.channelRowEnter,
                    motionStyles.channelCardSurface,
                    showDRE && motionStyles.channelCardSurfaceActive
                )}
                style={{ "--channel-index": rowIndex } as React.CSSProperties}
            >
                <div className={styles.channelCardHead}>
                    <div className="min-w-0">
                        <span className={styles.channelCardBadge}>{rawName}</span>
                        {productName && <p className={styles.channelCardProduct}>{productName}</p>}
                    </div>
                    <span className={styles.channelCardShare}>{share.toFixed(1)}% do produto</span>
                </div>

                <dl className={styles.channelCardMetrics}>
                    <div>
                        <dt>Faturamento</dt>
                        <dd>R$ {formatCurrencyRaw(channel.total_revenue)}</dd>
                    </div>
                    <div>
                        <dt>Ticket médio</dt>
                        <dd>R$ {formatCurrencyRaw(averageTicket)}</dd>
                    </div>
                    <div>
                        <dt>Itens</dt>
                        <dd>
                            {formatNumber(channel.items_sold)}
                            <span> ({formatNumber(channel.orders_count)} ped.)</span>
                        </dd>
                    </div>
                    <div>
                        <dt>ACOS / TACOS</dt>
                        <dd>{formatPct(acos)} / {formatPct(tacos)}</dd>
                    </div>
                    <div className={styles.channelCardMetricWide}>
                        <dt>Margem líquida</dt>
                        <dd className={profitTone}>{formatPct(realMarginPct)}</dd>
                    </div>
                </dl>

                <div className={styles.channelCardCosts}>
                    <div>
                        <span>Custos de marketplace</span>
                        <span>R$ {formatCurrencyRaw(mktplaceCosts)}</span>
                    </div>
                    <div>
                        <span>Operação e impostos</span>
                        <span>R$ {formatCurrencyRaw(opTaxesCosts)}</span>
                    </div>
                    <div>
                        <span>Custo do produto</span>
                        <span>R$ {formatCurrencyRaw(cost)}</span>
                    </div>
                    <div className={styles.channelCardResultRow}>
                        <span>Resultado líquido</span>
                        <span className={profitTone}>R$ {formatCurrencyRaw(profit)}</span>
                    </div>
                </div>

                <BareButton
                    type="button"
                    aria-expanded={showDRE}
                    onClick={() => setShowDRE((prev) => !prev)}
                    className={styles.channelCardDreToggle}
                >
                    <span>{showDRE ? "Ocultar DRE detalhado" : "Ver DRE detalhado deste canal"}</span>
                    <ChevronDown
                        className={cn(
                            "size-3.5",
                            motionStyles.chevron,
                            showDRE && motionStyles.chevronExpanded
                        )}
                        aria-hidden="true"
                    />
                </BareButton>

                <AnimatePresence initial={false}>
                    {showDRE && (
                        <motion.div
                            key="channel-card-dre"
                            className={motionStyles.collapseMotion}
                            initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                            animate={{
                                height: "auto",
                                opacity: 1,
                                y: 0,
                                transition: shouldReduceMotion ? { duration: 0 } : PANEL_TRANSITION,
                            }}
                            exit={
                                shouldReduceMotion
                                    ? { height: 0, opacity: 0, y: -6, transition: { duration: 0 } }
                                    : { height: 0, opacity: 0, y: -6, transition: PANEL_TRANSITION }
                            }
                        >
                            <div className={styles.channelCardDre}>
                        <div className={styles.channelCardDreHead}>
                            <span>+ Receita Bruta</span>
                            <span>R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                        </div>
                        <div>
                            <span>- Comissão ({commRate.toFixed(1)}%)</span>
                            <span>R$ {formatCurrencyRaw(displayCommission)}</span>
                        </div>
                        {fixedFeeAmount > 0 && (
                            <div>
                                <span>- Taxa Fixa Canal</span>
                                <span>R$ {formatCurrencyRaw(fixedFeeAmount)}</span>
                            </div>
                        )}
                        {pixSubsidyAmount > 0 && (
                            <div>
                                <span>- Afiliados ({pixSubsidyPct.toFixed(1)}%)</span>
                                <span>R$ {formatCurrencyRaw(pixSubsidyAmount)}</span>
                            </div>
                        )}
                        {erpSubsidyValue > 0 && (
                            <div>
                                <span>+ Ajuste Subsídio ERP</span>
                                <span className={styles.channelCardDreCredit}>R$ {formatCurrencyRaw(erpSubsidyValue)}</span>
                            </div>
                        )}
                        <div>
                            <span>- Frete</span>
                            <span>R$ {formatCurrencyRaw(channel.freight_amount || 0)}</span>
                        </div>
                        <div>
                            <span>- Custo Ads</span>
                            <span>R$ {formatCurrencyRaw(channel.ads_spend || 0)}</span>
                        </div>
                        <div>
                            <span>- Custo Produto ({costPct.toFixed(1)}%)</span>
                            <span>R$ {formatCurrencyRaw(channel.cost || 0)}</span>
                        </div>
                        <div>
                            <span>- Impostos ({taxRate.toFixed(2)}%)</span>
                            <span>R$ {formatCurrencyRaw(channel.tax_amount || 0)}</span>
                        </div>
                        {taxCreditValue > 0 && (
                            <div>
                                <span>+ Crédito ICMS</span>
                                <span className={styles.channelCardDreCredit}>R$ {formatCurrencyRaw(taxCreditValue)}</span>
                            </div>
                        )}
                        <div className={styles.channelCardDreTotal}>
                            <span>= Resultado</span>
                            <span className={profitTone}>
                                {formatPct(realMarginPct)} (R$ {formatCurrencyRaw(profit)})
                            </span>
                        </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className={styles.channelCardFoot}>
                    <Link href="/marketing" className={styles.channelCardLink}>
                        <span>Campanhas deste canal em Marketing</span>
                        <ExternalLink className="size-3" aria-hidden="true" />
                    </Link>
                </div>
            </article>
        )
    }

    return (
        <Fragment>
            <TableRow
                onClick={toggleExpand}
                aria-expanded={isExpanded}
                className={cn(
                    styles.channelRow,
                    motionStyles.channelRowEnter,
                    motionStyles.channelRowHighlight,
                    isExpanded && motionStyles.channelRowHighlightActive
                )}
                style={{ "--channel-index": rowIndex } as React.CSSProperties}
            >
                {/* Canal */}
                <TableCell>
                    <div className={styles.channelIdentity}>
                        <BareButton
                            type="button"
                            aria-expanded={isExpanded}
                            aria-label={`${isExpanded ? "Recolher" : "Expandir"} detalhes de ${rawName}`}
                            onClick={(e) => {
                                e.stopPropagation()
                                toggleExpand()
                            }}
                            className={styles.channelToggle}
                            title={isExpanded ? "Recolher detalhes" : "Expandir detalhes"}
                        >
                            <ChevronDown
                                className={cn(
                                    "w-3.5 h-3.5",
                                    motionStyles.chevron,
                                    isExpanded && motionStyles.chevronExpanded
                                )}
                                aria-hidden="true"
                            />
                        </BareButton>
                        <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                            getChannelBadgeStyle(rawName)
                        )}>
                            {rawName}
                        </span>
                        <span className={styles.channelShare}>
                            {formatPct(share)} share
                        </span>
                    </div>
                </TableCell>

                {/* Faturamento */}
                <TableCell className={styles.channelRevenue}>
                    R$ {formatCurrencyRaw(channel.total_revenue)}
                </TableCell>

                {/* Preço médio por item (mesma métrica da tabela pai) */}
                <TableCell className={styles.channelAmount}>
                    R$ {formatCurrencyRaw(averagePricePerItem)}
                </TableCell>

                {/* Itens */}
                <TableCell className={styles.channelNumber}>
                    <p className={styles.channelValue}>{formatNumber(channel.items_sold)}</p>
                    <p className={styles.channelSub}>{formatNumber(channel.orders_count)} ped.</p>
                </TableCell>

                {/* ACOS */}
                <TableCell className={styles.channelMetric}>
                    {acos > 0 ? formatPct(acos) : '—'}
                </TableCell>

                {/* TACOS */}
                <TableCell className={styles.channelMetric}>
                    {tacos > 0 ? formatPct(tacos) : '—'}
                </TableCell>

                {/* Margem Líquida */}
                <TableCell>
                    <div className={styles.channelMarginWrap}>
                        <span className={cn(styles.channelMargin, marginChipTone(realMarginPct))}>
                            {formatPct(realMarginPct)}
                        </span>
                    </div>
                </TableCell>

                {/* Coluna do chevron (alinhamento com a tabela pai) */}
                <TableCell aria-hidden="true" />
            </TableRow>

            {/* Painel do canal — DRE por grupos de custo, composição e resultado. */}
            <AnimatePresence initial={false}>
                {isExpanded && (
                    <tr key="channel-panel" className={styles.breakdownRow}>
                        <TableCell colSpan={colSpan} className="p-0">
                            <motion.div
                                className={motionStyles.collapseMotion}
                                initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                                animate={{
                                    height: "auto",
                                    opacity: 1,
                                    y: 0,
                                    transition: shouldReduceMotion ? { duration: 0 } : PANEL_TRANSITION,
                                }}
                                exit={
                                    shouldReduceMotion
                                        ? { height: 0, opacity: 0, y: -6, transition: { duration: 0 } }
                                        : { height: 0, opacity: 0, y: -6, transition: PANEL_TRANSITION }
                                }
                            >
                <div className={styles.channelPanel}>
                    <div className={styles.channelGrid}>
                        <div className={cn(styles.channelLedger, motionStyles.panelLedgerEnter)}>
                            <div className={styles.ledgerHead}>
                                <span>Lançamento</span>
                                <span>Valor</span>
                            </div>

                            <div className={styles.ledgerRevenue}>
                                <span>+ Receita bruta</span>
                                <span>R$ {formatCurrencyRaw(channel.total_revenue)}</span>
                            </div>

                            <p className={cn(styles.ledgerGroup, styles.toneMarket)}>
                                <i className={styles.ledgerDot} aria-hidden="true" />
                                Marketplace
                            </p>
                            <LedgerLine
                                label="− Comissão"
                                rate={formatPct(commRate)}
                                value={`R$ ${formatCurrencyRaw(displayCommission)}`}
                            />
                            {fixedFeeAmount > 0 && (
                                <LedgerLine
                                    label="− Taxa fixa do canal"
                                    value={`R$ ${formatCurrencyRaw(fixedFeeAmount)}`}
                                />
                            )}
                            {pixSubsidyAmount > 0 && (
                                <LedgerLine
                                    label="− Afiliados"
                                    rate={formatPct(pixSubsidyPct)}
                                    value={`R$ ${formatCurrencyRaw(pixSubsidyAmount)}`}
                                />
                            )}
                            {erpSubsidyValue > 0 && (
                                <LedgerLine
                                    label="+ Ajuste subsídio ERP"
                                    value={`R$ ${formatCurrencyRaw(erpSubsidyValue)}`}
                                    credit
                                />
                            )}
                            <LedgerLine
                                label="− Frete"
                                value={`R$ ${formatCurrencyRaw(channel.freight_amount || 0)}`}
                            />

                            <p className={cn(styles.ledgerGroup, styles.toneOps)}>
                                <i className={styles.ledgerDot} aria-hidden="true" />
                                Operação e impostos
                            </p>
                            <LedgerLine
                                label="− Custo Ads"
                                value={`R$ ${formatCurrencyRaw(channel.ads_spend || 0)}`}
                            />
                            <LedgerLine
                                label="− Logística (R$)"
                                value={`R$ ${formatCurrencyRaw(channel.logistics_amount || 0)}`}
                            />
                            <LedgerLine
                                label="− Impostos"
                                rate={formatPct(taxRate, 2)}
                                value={`R$ ${formatCurrencyRaw(channel.tax_amount || 0)}`}
                            />

                            <p className={cn(styles.ledgerGroup, styles.toneProduct)}>
                                <i className={styles.ledgerDot} aria-hidden="true" />
                                Custo do produto
                            </p>
                            <LedgerLine
                                label="− Custo do produto"
                                rate={formatPct(costPct)}
                                value={`R$ ${formatCurrencyRaw(channel.cost || 0)}`}
                            />

                            {taxCreditValue > 0 && (
                                <div className={styles.ledgerCredits}>
                                    <LedgerLine
                                        label="+ Crédito ICMS"
                                        value={`R$ ${formatCurrencyRaw(taxCreditValue)}`}
                                        credit
                                    />
                                </div>
                            )}
                        </div>

                        <aside className={cn(styles.channelAside, motionStyles.panelAsideEnter)} aria-label="Composição do canal">
                            <div className={styles.asideTicket}>
                                <span className={styles.asideLabel}>Ticket médio</span>
                                <strong className={styles.asideTicketValue}>
                                    R$ {formatCurrencyRaw(averageTicket)}
                                </strong>
                                <span className={styles.asideMeta}>
                                    {formatNumber(channel.orders_count)} pedidos · {formatNumber(channel.items_sold)} itens
                                </span>
                            </div>

                            <div className={styles.asideDistribution}>
                                <div className={styles.asideCaption}>
                                    <span>Distribuição da receita</span>
                                    <span className={styles.asideCaptionUnit}>% da receita</span>
                                </div>

                                <div className={styles.distList}>
                                    <DistributionRow
                                        name="Custo do produto"
                                        value={`R$ ${formatCurrencyRaw(cost)}`}
                                        percent={formatPct(costPct)}
                                        width={costPct}
                                        tone={styles.toneProduct}
                                        index={0}
                                    />
                                    <DistributionRow
                                        name="Custos de marketplace"
                                        value={`R$ ${formatCurrencyRaw(mktplaceCosts)}`}
                                        percent={formatPct(mktplacePct)}
                                        width={mktplacePct}
                                        tone={styles.toneMarket}
                                        index={1}
                                    />
                                    <DistributionRow
                                        name="Operação e impostos"
                                        value={`R$ ${formatCurrencyRaw(opTaxesCosts)}`}
                                        percent={formatPct(opTaxesPct)}
                                        width={opTaxesPct}
                                        tone={styles.toneOps}
                                        index={2}
                                    />
                                    <DistributionRow
                                        name="Margem líquida"
                                        value={`R$ ${formatCurrencyRaw(profit)}`}
                                        percent={formatPct(realMarginPct)}
                                        width={Math.abs(realMarginPct)}
                                        tone={profit >= 0 ? styles.toneResult : styles.toneNegative}
                                        emphasis
                                        index={3}
                                    />
                                </div>

                                <p className={styles.asideNote}>
                                    Percentuais calculados sobre a receita bruta do canal.
                                </p>
                            </div>

                            <Link href="/marketing" className={styles.asideLink}>
                                <span>Analisar campanhas de Ads deste canal em Marketing</span>
                                <ExternalLink className="size-3" aria-hidden="true" />
                            </Link>
                        </aside>
                    </div>

                    <div className={cn(styles.channelResult, motionStyles.panelResultEnter)}>
                        <div className={styles.resultLabel}>
                            <span className={styles.resultTitle}>= Resultado</span>
                            <span className={cn(styles.resultChip, profit < 0 && styles.resultChipNegative)}>
                                {formatPct(realMarginPct)}
                            </span>
                            <span className={styles.resultCaption}>margem líquida</span>
                        </div>
                        <span className={cn(styles.resultValue, profit < 0 && styles.resultNegative)}>
                            R$ {formatCurrencyRaw(profit)}
                        </span>
                    </div>
                </div>
                            </motion.div>
                        </TableCell>
                    </tr>
                )}
            </AnimatePresence>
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
    colSpan = 7,
}: ProductChannelBreakdownProps) {
    const [expandedChannel, setExpandedChannel] = useState<string | null>(null)
    const [showAllChannels, setShowAllChannels] = useState(false)

    const { marketplaceConfigs } = useMarketplaceConfigs()
    const globalConfigs = useFinancialConfigs()
    const { data = [], isLoading, isError } = useProductChannelStats(sku, startDate, endDate)

    const normalizedSelected = useMemo(
        () => (selectedChannels || []).map((ch) => ch.trim().toUpperCase()).filter(Boolean),
        [selectedChannels],
    )
    const normalizedChannels = useMemo(
        () => data.map((channel) => ({ channel, upper: channel.channel.trim().toUpperCase() })),
        [data],
    )

    const renderMessage = (message: string, isError = false) =>
        renderMode === 'cards' ? (
            <div className={cn(styles.channelCardsState, isError && styles.channelCardsStateError)}>
                {message}
            </div>
        ) : (
            <TableRow className={styles.channelStateRow}>
                <TableCell colSpan={colSpan} className={cn(styles.channelStateCell, isError && styles.channelStateError)}>
                    {message}
                </TableCell>
            </TableRow>
        )

    if (!sku || sku === "undefined") return renderMessage('Nenhum canal encontrado.')

    if (isLoading) {
        return renderMode === 'cards' ? (
            <div className={cn(styles.channelCardsState, styles.channelCardsLoading)}>
                <Spinner size="sm" variant="primary" />
                <span>Carregando canais...</span>
            </div>
        ) : (
            <TableRow className={styles.channelStateRow}>
                <TableCell colSpan={colSpan} className={styles.channelStateCell}>
                    <div className={styles.channelStateLoading}>
                        <Spinner size="sm" variant="primary" />
                        <span>Carregando canais...</span>
                    </div>
                </TableCell>
            </TableRow>
        )
    }

    if (isError) return renderMessage('Erro ao carregar dados dos canais.', true)

    if (!data.length) return renderMessage('Nenhum canal com vendas no período.')

    const grandTotal = data.reduce((acc, curr) => acc + curr.total_revenue, 0)

    const hasChannelFilter = normalizedSelected.length > 0
    const filteredChannels = hasChannelFilter && !showAllChannels
        ? (() => {
            const matches = normalizedChannels
                .filter(({ upper }) =>
                    normalizedSelected.some((sel) => upper.includes(sel) || sel.includes(upper))
                )
                .map(({ channel }) => channel)
            return matches.length > 0 ? matches : data
        })()
        : data
    const isDisplayingFiltered = hasChannelFilter && !showAllChannels && filteredChannels.length < data.length

    if (renderMode === 'cards') {
        return (
            <div className={styles.channelCards}>
                {hasChannelFilter && (
                    <div className={styles.channelCardsNotice}>
                        <span>
                            Canal filtrado: <strong>{selectedChannels?.join(", ")}</strong>
                            {isDisplayingFiltered && ` (${filteredChannels.length} de ${data.length})`}
                        </span>
                        <BareButton
                            type="button"
                            onClick={() => setShowAllChannels((prev) => !prev)}
                            className={styles.channelCardsNoticeAction}
                        >
                            {showAllChannels ? "Restringir ao canal ativo" : "Ver todos os canais"}
                        </BareButton>
                    </div>
                )}
                {filteredChannels.map((channel, index) => (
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
                        colSpan={colSpan}
                        rowIndex={index}
                    />
                ))}
            </div>
        )
    }

    return (
        <Fragment>
            {hasChannelFilter && (
                <TableRow className={styles.channelNoticeRow}>
                    <TableCell colSpan={colSpan} className={styles.channelNoticeCell}>
                        <div className={styles.channelNotice}>
                            <span>
                                Canal filtrado: <strong>{selectedChannels?.join(", ")}</strong>
                                {isDisplayingFiltered && ` (${filteredChannels.length} de ${data.length})`}
                            </span>
                            <BareButton
                                type="button"
                                onClick={() => setShowAllChannels((prev) => !prev)}
                                className={styles.channelNoticeAction}
                            >
                                {showAllChannels ? "Restringir ao canal ativo" : "Ver todos os canais"}
                            </BareButton>
                        </div>
                    </TableCell>
                </TableRow>
            )}
            {filteredChannels.map((channel, index) => (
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
                    colSpan={colSpan}
                    rowIndex={index}
                />
            ))}
        </Fragment>
    )
}
