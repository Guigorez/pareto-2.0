'use client'

import React, { useState, useMemo, useEffect, useRef } from "react"
import Image from "next/image"
import { AnimatePresence, motion } from "framer-motion"
import {
    DollarSign,
    Package,
    Store,
    Boxes,
    Check,
    ChevronDown,
    SlidersHorizontal,
    Scale,
} from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import {
    resolveBilledWeightKg,
    resolveChannelConfig,
    simulateChannelEconomics,
    estimateMarketplaceTargetPrice,
} from "@/lib/marketplace-rules"
import styles from "./GoalMarginSimulator.module.css"

const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const formatCurrency = (val: number) => currencyFormatter.format(val)

const SIM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const SIM_TWEEN_MS = 420

function prefersReducedMotionNow() {
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(prefersReducedMotionNow)
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
        const query = window.matchMedia('(prefers-reduced-motion: reduce)')
        const sync = () => setReduced(query.matches)
        sync()
        query.addEventListener?.('change', sync)
        return () => query.removeEventListener?.('change', sync)
    }, [])
    return reduced
}

/** Resolve a curva cubic-bezier(0.22, 1, 0.36, 1) para um progresso linear em [0, 1]. */
function solveSimEase(x: number) {
    if (x <= 0) return 0
    if (x >= 1) return 1
    const x1 = 0.22
    const y1 = 1
    const x2 = 0.36
    const y2 = 1
    let low = 0
    let high = 1
    for (let i = 0; i < 14; i += 1) {
        const mid = (low + high) / 2
        const inv = 1 - mid
        const bx = 3 * inv * inv * mid * x1 + 3 * inv * mid * mid * x2 + mid * mid * mid
        if (bx < x) low = mid
        else high = mid
    }
    const t = (low + high) / 2
    const inv = 1 - t
    return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t
}

function useAnimatedNumber(target: number, reduced: boolean, duration = SIM_TWEEN_MS) {
    const safeTarget = Number.isFinite(target) ? target : 0
    const [display, setDisplay] = useState(safeTarget)
    const displayRef = useRef(safeTarget)
    const frameRef = useRef<number | null>(null)

    useEffect(() => {
        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current)
            frameRef.current = null
        }
        const from = displayRef.current
        if (reduced || from === safeTarget) {
            displayRef.current = safeTarget
            setDisplay(safeTarget)
            return
        }
        const start = performance.now()
        const step = (now: number) => {
            const elapsed = Math.min(1, (now - start) / duration)
            if (elapsed >= 1) {
                displayRef.current = safeTarget
                setDisplay(safeTarget)
                frameRef.current = null
                return
            }
            const next = from + (safeTarget - from) * solveSimEase(elapsed)
            displayRef.current = next
            setDisplay(next)
            frameRef.current = requestAnimationFrame(step)
        }
        frameRef.current = requestAnimationFrame(step)
        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
        }
    }, [safeTarget, reduced, duration])

    return reduced ? safeTarget : display
}

function AnimatedValue({
    value,
    reduced,
    format,
}: {
    value: number
    reduced: boolean
    format: (value: number) => React.ReactNode
}) {
    const display = useAnimatedNumber(value, reduced)
    return <>{format(display)}</>
}

function CompareCell({
    mkt,
    simulation,
    active,
    reduced,
}: {
    mkt: string
    simulation: ReturnType<typeof simulateChannelEconomics>
    active: boolean
    reduced: boolean
}) {
    const mktComm = simulation.resolvedComm
    const mktFreight = simulation.resolvedFreight
    const nProfit = simulation.netProfit
    const mPct = simulation.marginPct

    return (
        <div className={cn(styles.compareCell, active && styles.compareCellActive)}>
            <div className={styles.compareTop}>
                <span>{mkt}</span>
                <span className={cn(
                    styles.comparePct,
                    mPct >= 15
                        ? styles.comparePctGood
                        : mPct >= 0
                            ? styles.comparePctMid
                            : styles.comparePctBad
                )}>
                    <AnimatedValue value={mPct} reduced={reduced} format={(v) => `${v.toFixed(1)}%`} />
                </span>
            </div>
            <div className={cn(
                styles.compareProfit,
                nProfit >= 0 ? styles.compareProfitPositive : styles.compareProfitNegative
            )}>
                <AnimatedValue value={nProfit} reduced={reduced} format={(v) => formatCurrency(v)} />
            </div>
            <div className={styles.compareTax}>
                Taxas: {(mktComm.effectiveRatePercent + mktFreight.effectivePercent).toFixed(0)}%
            </div>
        </div>
    )
}

function BreakdownRow({
    label,
    value,
    fillClassName,
    isCredit,
    grossRevenue,
    reduced,
}: {
    label: string
    value: number
    fillClassName: string
    isCredit?: boolean
    grossRevenue: number
    reduced: boolean
}) {
    const percentOfRevenue = grossRevenue > 0 ? (Math.abs(value) / grossRevenue) * 100 : 0

    return (
        <div className={styles.breakdownRow}>
            <div className={styles.breakdownRowTop}>
                <span className={cn(
                    styles.breakdownLabel,
                    isCredit && styles.breakdownLabelCredit
                )}>
                    {label}
                </span>
                <div className={styles.breakdownFigures}>
                    <span className={styles.breakdownPct}>
                        <AnimatedValue
                            value={percentOfRevenue}
                            reduced={reduced}
                            format={(v) => `(${v.toFixed(1)}%)`}
                        />
                    </span>
                    <span className={cn(
                        styles.breakdownValue,
                        isCredit && styles.breakdownValueCredit
                    )}>
                        <AnimatedValue
                            value={value}
                            reduced={reduced}
                            format={(v) => `${isCredit ? "+" : "-"}${formatCurrency(v)}`}
                        />
                    </span>
                </div>
            </div>

            {!isCredit && (
                <div className={styles.progressTrack}>
                    <motion.div
                        initial={reduced ? false : { width: 0 }}
                        animate={{ width: `${Math.min(100, percentOfRevenue)}%` }}
                        transition={reduced ? { duration: 0 } : { duration: 0.52, ease: SIM_EASE }}
                        className={cn(styles.progressFill, fillClassName)}
                    />
                </div>
            )}
        </div>
    )
}

const MARKETPLACE_OPTIONS = [
    { id: 'GERAL', label: 'Geral / ERP', logo: undefined },
    { id: 'ML', label: 'Mercado Livre', logo: '/logos/mercado-libre.svg' },
    { id: 'SHOPEE', label: 'Shopee', logo: '/logos/shopee.svg' },
    { id: 'AMAZON', label: 'Amazon', logo: '/logos/amazon.svg' },
    { id: 'MAGALU', label: 'Magalu', logo: '/logos/magalu.svg' },
    { id: 'SITE', label: 'Site', logo: '/logos/site.svg' },
    { id: 'TIKTOK', label: 'TikTok', logo: '/logos/tiktok.svg' },
] as const

const COMPARE_CHANNELS = MARKETPLACE_OPTIONS.map((mkt) => mkt.id)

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
    onSave: (newMargin: number, newPrice?: number) => void
    initialMarketplaceId?: string
    lockMarketplace?: boolean
    initialPrice?: number
    initialInputType?: 'price' | 'margin'
}

export function GoalMarginSimulator(props: GoalMarginSimulatorProps) {
    const resetKey = props.isOpen
        ? JSON.stringify([
            props.productName,
            props.sku,
            props.volumeGoal,
            props.cost,
            props.taxCredit,
            props.currentMargin,
            props.initialMarketplaceId ?? 'mgl',
            props.initialPrice ?? null,
            props.initialInputType ?? 'margin',
        ])
        : 'closed'

    return <GoalMarginSimulatorContent key={resetKey} {...props} />
}

function GoalMarginSimulatorContent({
    isOpen,
    onOpenChange,
    productName: initialProductName,
    sku: initialSku,
    weekNumber,
    volumeGoal,
    currentMargin,
    cost: initialCost,
    taxCredit: initialTaxCredit,
    onSave,
    initialMarketplaceId = 'mgl',
    initialPrice,
    initialInputType = 'margin',
}: GoalMarginSimulatorProps) {
    // Mapeia mgl para MAGALU, etc.
    const initialMkt = useMemo(() => {
        const id = (initialMarketplaceId || '').toUpperCase()
        if (id === 'ML' || id === 'MELI') return 'ML'
        if (id === 'SHOPEE' || id === 'SHOP' || id === 'SHO') return 'SHOPEE'
        if (id === 'AMAZON' || id === 'AMZN' || id === 'AMZ') return 'AMAZON'
        if (id === 'MAGALU' || id === 'MGL') return 'MAGALU'
        if (id === 'SITE') return 'SITE'
        if (id === 'TIKTOK' || id === 'TIK TOK') return 'TIKTOK'
        return 'GERAL'
    }, [initialMarketplaceId])

    // Estado do formulário
    const [price, setPrice] = useState<number>(
        initialInputType === 'price' && initialPrice !== undefined && initialPrice > 0
            ? initialPrice
            : 0
    )
    const [volume, setVolume] = useState<number>(volumeGoal > 0 ? volumeGoal : 100)
    const [cmv, setCmv] = useState<number>(initialCost || 0)
    const [taxCredit, setTaxCredit] = useState<number>(initialTaxCredit || 0)
    const [taxCreditOverride, setTaxCreditOverride] = useState<number | null>(null)
    const [ads, setAds] = useState<number>(0)
    const [otherCosts, setOtherCosts] = useState<number>(0)
    const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU' | 'SITE' | 'TIKTOK'>(initialMkt)
    const [isCompareMode, setIsCompareMode] = useState(false)
    const [inputType, setInputType] = useState<'price' | 'margin'>(initialInputType)
    const [marginInput, setMarginInput] = useState<number>(currentMargin || 20)

    const [comboboxOpen, setComboboxOpen] = useState(false)
    const [productName, setProductName] = useState(initialProductName || "")
    const [selectedSku, setSelectedSku] = useState<string | null>(initialSku || null)
    const reducedMotion = usePrefersReducedMotion()

    const { data: inventory = [], isLoading } = useInventory(200)
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const inventoryByMaterialId = useMemo(() => {
        const map = new Map<string, (typeof inventory)[number]>()
        for (const item of inventory) {
            const key = item.material_id.toString()
            if (!map.has(key)) map.set(key, item)
        }
        return map
    }, [inventory])

    const catalogLookup = useMemo(() => {
        const bySku = new Map<string, number>()
        const byName = new Map<string, number>()
        catalogData.forEach((item, index) => {
            const sku = (item.product_sku || "").trim().toLowerCase()
            if (sku && !bySku.has(sku)) bySku.set(sku, index)
            const name = (item.erp_name || "").trim().toLowerCase()
            if (name && !byName.has(name)) byName.set(name, index)
        })
        return { bySku, byName }
    }, [catalogData])

    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {}
        catalogData.forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    const selectedTaxCredit = useMemo(() => {
        if (!selectedSku) return null
        const currentItem = inventoryByMaterialId.get(selectedSku)
        const skuToLook = currentItem?.sku?.trim() || selectedSku
        return taxCreditMap[skuToLook] ?? null
    }, [selectedSku, inventoryByMaterialId, taxCreditMap])

    const effectiveTaxCredit = selectedSku
        ? (taxCreditOverride ?? selectedTaxCredit ?? taxCredit)
        : taxCredit

    const selectedBilledWeightKg = useMemo(() => {
        const currentItem = selectedSku
            ? inventoryByMaterialId.get(selectedSku)
            : undefined
        const skuToLook = (currentItem?.sku || selectedSku || "").trim().toLowerCase()
        const nameToLook = (productName || currentItem?.product_name || "").trim().toLowerCase()
        const skuIndex = skuToLook ? catalogLookup.bySku.get(skuToLook) : undefined
        const nameIndex = nameToLook ? catalogLookup.byName.get(nameToLook) : undefined
        const profileIndex =
            skuIndex !== undefined && nameIndex !== undefined
                ? Math.min(skuIndex, nameIndex)
                : (skuIndex ?? nameIndex)
        const profile = profileIndex !== undefined ? catalogData[profileIndex] : undefined
        if (!profile) return null
        return resolveBilledWeightKg(
            profile.weight_kg,
            profile.length_cm,
            profile.width_cm,
            profile.height_cm
        )
    }, [selectedSku, inventoryByMaterialId, catalogData, catalogLookup, productName])

    const currentMktData = useMemo(
        () => resolveChannelConfig(marketplace, marketplaceConfigs, configs),
        [marketplace, marketplaceConfigs, configs]
    )
    const freightRate = currentMktData.freightRate
    const baseTaxPercent = currentMktData.baseTaxPercent
    const channelDifalPercent = currentMktData.channelDifalPercent
    const effectiveTaxPercent = currentMktData.effectiveTaxPercent
    const taxRate = currentMktData.taxRate
    const logisticsPerUnit = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)

    const calculatedPrice = useMemo(() => {
        if (inputType !== 'margin' || volume <= 0) return price

        const targetMargin = marginInput / 100
        const fixedOtherPerUnit = (ads + otherCosts) / (volume > 0 ? volume : 1)
        const fixedUnitCosts = cmv + logisticsPerUnit - effectiveTaxCredit + fixedOtherPerUnit

        const targetPrice = estimateMarketplaceTargetPrice({
            seedPrice: (cmv * 1.5) || 100,
            fixedUnitCosts,
            freightRate,
            taxRate,
            logisticsRate: 0,
            adsRate: 0,
            targetMarginPct: targetMargin,
            marketplaceConfig: currentMktData.config,
            fallbackCommissionPercent: currentMktData.fallbackCommission,
            weightKg: selectedBilledWeightKg,
        })

        return targetPrice > 0 ? Number(targetPrice.toFixed(2)) : price
    }, [inputType, marginInput, volume, cmv, logisticsPerUnit, effectiveTaxCredit, ads, otherCosts, freightRate, taxRate, price, currentMktData, selectedBilledWeightKg])

    const simulation = useMemo(() => {
        const activePrice = inputType === 'margin' ? calculatedPrice : price
        return simulateChannelEconomics({
            price: activePrice,
            volume,
            cmv,
            channel: marketplace,
            marketplaceConfigs,
            globalConfigs: configs,
            taxCreditPerUnit: effectiveTaxCredit,
            weightKg: selectedBilledWeightKg,
            adsTotal: ads,
            otherCostsTotal: otherCosts,
        })
    }, [calculatedPrice, price, inputType, volume, cmv, marketplace, marketplaceConfigs, configs, effectiveTaxCredit, selectedBilledWeightKg, ads, otherCosts])

    const compareSimulations = useMemo(() => {
        if (!isCompareMode) return []
        const price = simulation.activePrice
        return COMPARE_CHANNELS.map((mkt) => ({
            id: mkt,
            simulation: simulateChannelEconomics({
                price,
                volume,
                cmv,
                channel: mkt,
                marketplaceConfigs,
                globalConfigs: configs,
                taxCreditPerUnit: effectiveTaxCredit,
                weightKg: selectedBilledWeightKg,
                adsTotal: ads,
                otherCostsTotal: otherCosts,
            }),
        }))
    }, [isCompareMode, simulation.activePrice, volume, cmv, marketplaceConfigs, configs, effectiveTaxCredit, selectedBilledWeightKg, ads, otherCosts])

    const handleSave = () => {
        const finalMargin = inputType === 'margin' ? marginInput : simulation.marginPct
        const finalPrice = simulation.activePrice
        onSave(Number(finalMargin.toFixed(2)), Number(finalPrice.toFixed(2)))
        onOpenChange(false)
    }

    const breakdownItems = [
        {
            label: simulation.resolvedComm.appliedRule && (simulation.resolvedComm.fixedFee > 0 || simulation.resolvedComm.pixSubsidyPercent > 0)
                ? `Comissão do Canal (${simulation.resolvedComm.commissionPercent}% + R$ ${simulation.resolvedComm.fixedFee.toFixed(0)}${simulation.resolvedComm.pixSubsidyPercent > 0 ? ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados` : ''})`
                : `Comissão do Canal (${simulation.resolvedComm.commissionPercent.toFixed(1)}%)`,
            value: simulation.commissionCost,
            fillClassName: styles.fillCommission,
        },
        {
            label: simulation.resolvedFreight.isRuleApplied
                ? simulation.resolvedFreight.belowFreeShippingMinPrice
                    ? `Frete Peso (< R$ 79 — isento)`
                    : `Frete por Peso (${selectedBilledWeightKg} kg — ${formatCurrency(simulation.resolvedFreight.amount)}/un)`
                : `Frete Retido (${(freightRate * 100).toFixed(1)}%)`,
            value: simulation.freightCost,
            fillClassName: styles.fillFreight,
        },
        {
            label: channelDifalPercent > 0
                ? `Tributos & Impostos (${effectiveTaxPercent.toFixed(2).replace('.', ',')}% — ${baseTaxPercent.toFixed(2).replace('.', ',')}% + ${channelDifalPercent.toFixed(2).replace('.', ',')}% DIFAL)`
                : `Tributos & Impostos (${effectiveTaxPercent.toFixed(2).replace('.', ',')}%)`,
            value: simulation.taxCost,
            fillClassName: styles.fillTax,
        },
        { label: 'Custo da Mercadoria (CMV)', value: simulation.totalCmv, fillClassName: styles.fillCmv },
        { label: 'Investimento em Tráfego (ADS)', value: simulation.adsCost, fillClassName: styles.fillAds },
        { label: 'Manuseio e Logística de Pedidos', value: simulation.logisticsCost, fillClassName: styles.fillLogistics },
        { label: 'Outros Custos Fixos/Operacionais', value: simulation.otherCostTotal, fillClassName: styles.fillOther },
        { label: 'Crédito de ICMS (Abatimento)', value: simulation.totalTaxCredit, isCredit: true, fillClassName: styles.fillCommission },
    ]

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className={styles.dialog}>
                <DialogHeader className={styles.header}>
                    <div className={styles.titleRow}>
                        <div className={styles.titleBlock}>
                            <DialogTitle className={styles.title}>
                                <span className={styles.titleIcon}>
                                    <Scale aria-hidden="true" />
                                </span>
                                <span>Simulador de Viabilidade & Margem</span>
                                {weekNumber ? (
                                    <span className={styles.weekBadge}>Semana {weekNumber}</span>
                                ) : null}
                            </DialogTitle>
                            <DialogDescription className={styles.description}>
                                Ajuste os parâmetros econômicos do produto e simule o impacto das margens por canal de venda.
                            </DialogDescription>
                        </div>

                        {/* Chips de Parâmetros Globais */}
                        <div className={styles.chips}>
                            <div className={styles.chip}>
                                <span className={styles.chipLabel}>Impostos</span>
                                <span className={styles.chipValue}>{(taxRate * 100).toFixed(1)}%</span>
                            </div>
                            <div className={styles.chip}>
                                <span className={styles.chipLabel}>Logística</span>
                                <span className={styles.chipValue}>{formatCurrency(logisticsPerUnit)}/un</span>
                            </div>
                        </div>
                    </div>
                </DialogHeader>

                {/* ── Grid Principal: 2 Colunas ── */}
                <div className={styles.body}>
                    <div className={styles.grid}>

                        {/* Coluna da Esquerda: Inputs de Modelagem */}
                        <div className={styles.leftCol}>

                            {/* Painel: Seleção de Produto */}
                            <section className={styles.panel}>
                                <h3 className={styles.sectionTitle}>
                                    <Package className={styles.sectionIcon} aria-hidden="true" />
                                    <span>1. Produto Base</span>
                                </h3>

                                <div className={styles.field}>
                                    <span className={styles.label}>Buscar no Inventário / Catálogo</span>
                                    <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                                        <PopoverTrigger asChild>
                                            <button
                                                type="button"
                                                role="combobox"
                                                aria-haspopup="listbox"
                                                aria-expanded={comboboxOpen}
                                                aria-controls="goal-sim-product-list"
                                                className={styles.selectTrigger}
                                            >
                                                <span className={cn(styles.selectValue, !productName && styles.selectValuePlaceholder)}>
                                                    {productName ? productName : isLoading ? "Carregando produtos..." : "Selecionar produto..."}
                                                </span>
                                                <ChevronDown className={styles.selectChevron} aria-hidden="true" />
                                            </button>
                                        </PopoverTrigger>
                                        <PopoverContent className={styles.popoverContent} align="start">
                                            <Command className={styles.command}>
                                                <CommandInput
                                                    placeholder="Buscar por nome ou SKU..."
                                                    wrapperClassName={styles.commandInputWrap}
                                                    className={styles.commandInput}
                                                />
                                                <CommandList id="goal-sim-product-list" className={styles.commandList}>
                                                    <CommandEmpty className={styles.commandEmpty}>Nenhum produto encontrado.</CommandEmpty>
                                                    <CommandGroup>
                                                        {inventory.map((item) => (
                                                            <CommandItem
                                                                key={item.material_id}
                                                                value={`${item.product_name} ${item.sku || ""}`}
                                                                onSelect={() => {
                                                                    setProductName(item.product_name || "")
                                                                    setSelectedSku(item.material_id.toString())
                                                                    setCmv(item.cost_price || 0)
                                                                    setTaxCreditOverride(null)
                                                                    setComboboxOpen(false)
                                                                }}
                                                                className={styles.commandItem}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        styles.checkIcon,
                                                                        selectedSku === item.material_id.toString() && styles.checkIconVisible
                                                                    )}
                                                                    aria-hidden="true"
                                                                />
                                                                <div className={styles.productOptionText}>
                                                                    <span className={styles.productOptionName}>
                                                                        {item.product_name || `Produto ${item.material_id}`}
                                                                    </span>
                                                                    {item.sku && (
                                                                        <span className={styles.productOptionMeta}>
                                                                            SKU: {item.sku} • CMV: {formatCurrency(item.cost_price || 0)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                    <p className={styles.hint}>
                                        Preenche automaticamente CMV base e crédito de ICMS vinculado ao produto.
                                    </p>
                                </div>
                            </section>

                            {/* Painel: Pricing e Volume */}
                            <section className={styles.panel}>
                                <div className={styles.sectionHead}>
                                    <h3 className={styles.sectionTitle}>
                                        <DollarSign className={styles.sectionIcon} aria-hidden="true" />
                                        <span>2. Preço & Volume</span>
                                    </h3>

                                    <div className={styles.choice} role="group" aria-label="Modo de entrada">
                                        <button
                                            type="button"
                                            aria-pressed={inputType === 'price'}
                                            onClick={() => {
                                                if (inputType !== 'price') {
                                                    setPrice(Number(calculatedPrice.toFixed(2)))
                                                    setInputType('price')
                                                }
                                            }}
                                            className={cn(styles.choiceButton, inputType === 'price' && styles.choiceButtonChosen)}
                                        >
                                            Preço
                                        </button>
                                        <button
                                            type="button"
                                            aria-pressed={inputType === 'margin'}
                                            onClick={() => {
                                                if (inputType !== 'margin') {
                                                    setMarginInput(Number(simulation.marginPct.toFixed(1)))
                                                    setInputType('margin')
                                                }
                                            }}
                                            className={cn(styles.choiceButton, inputType === 'margin' && styles.choiceButtonChosen)}
                                        >
                                            Margem %
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.field}>
                                    <label className={styles.label} htmlFor="goal-sim-price-margin">
                                        {inputType === 'price' ? 'Preço de Venda Unitário' : 'Margem Alvo Desejada (%)'}
                                    </label>
                                    <div className={styles.numberBox}>
                                        <span className={styles.numberUnit} aria-hidden="true">
                                            {inputType === 'price' ? 'R$' : '%'}
                                        </span>
                                        <input
                                            id="goal-sim-price-margin"
                                            type="number"
                                            step="0.01"
                                            value={inputType === 'price' ? price : marginInput}
                                            onChange={(e) => {
                                                const val = Number(e.target.value)
                                                if (inputType === 'price') setPrice(val)
                                                else setMarginInput(val)
                                            }}
                                            className={styles.numberInput}
                                        />
                                    </div>
                                </div>

                                <div className={styles.field}>
                                    <label className={styles.label} htmlFor="goal-sim-volume">Volume de Vendas Mensal Estimado</label>
                                    <div className={styles.numberBox}>
                                        <span className={styles.numberUnit} aria-hidden="true">UN</span>
                                        <input
                                            id="goal-sim-volume"
                                            type="number"
                                            value={volume}
                                            onChange={(e) => setVolume(Number(e.target.value))}
                                            className={styles.numberInput}
                                        />
                                    </div>
                                </div>
                            </section>

                            {/* Painel: Custos da Mercadoria & Operação */}
                            <section className={styles.panel}>
                                <h3 className={styles.sectionTitle}>
                                    <Boxes className={styles.sectionIcon} aria-hidden="true" />
                                    <span>3. Custos & Deduções</span>
                                </h3>

                                <div className={styles.fieldGrid}>
                                    {/* CMV */}
                                    <div className={styles.field}>
                                        <label className={styles.label} htmlFor="goal-sim-cmv">Custo Unit. (CMV)</label>
                                        <div className={styles.numberBox}>
                                            <span className={styles.numberUnit} aria-hidden="true">R$</span>
                                            <input
                                                id="goal-sim-cmv"
                                                type="number"
                                                step="0.01"
                                                value={cmv}
                                                onChange={(e) => setCmv(Number(e.target.value))}
                                                className={styles.numberInput}
                                            />
                                        </div>
                                    </div>

                                    {/* Crédito ICMS */}
                                    <div className={styles.field}>
                                        <label className={cn(styles.label, styles.labelCredit)} htmlFor="goal-sim-icms">Créd. ICMS (Unit.)</label>
                                        <div className={cn(styles.numberBox, styles.numberBoxCredit)}>
                                            <span className={styles.numberUnit} aria-hidden="true">R$</span>
                                            <input
                                                id="goal-sim-icms"
                                                type="number"
                                                step="0.01"
                                                value={effectiveTaxCredit}
                                                onChange={(e) => {
                                                    const value = Number(e.target.value)
                                                    if (selectedSku) setTaxCreditOverride(value)
                                                    else setTaxCredit(value)
                                                }}
                                                className={styles.numberInput}
                                            />
                                        </div>
                                    </div>

                                    {/* ADS */}
                                    <div className={styles.field}>
                                        <label className={styles.label} htmlFor="goal-sim-ads">Invest. ADS (Total)</label>
                                        <div className={styles.numberBox}>
                                            <span className={styles.numberUnit} aria-hidden="true">R$</span>
                                            <input
                                                id="goal-sim-ads"
                                                type="number"
                                                value={ads}
                                                onChange={(e) => setAds(Number(e.target.value))}
                                                className={styles.numberInput}
                                            />
                                        </div>
                                    </div>

                                    {/* Outros Custos */}
                                    <div className={styles.field}>
                                        <label className={styles.label} htmlFor="goal-sim-other">Outros Custos (Tot.)</label>
                                        <div className={styles.numberBox}>
                                            <span className={styles.numberUnit} aria-hidden="true">R$</span>
                                            <input
                                                id="goal-sim-other"
                                                type="number"
                                                value={otherCosts}
                                                onChange={(e) => setOtherCosts(Number(e.target.value))}
                                                className={styles.numberInput}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </section>

                        </div>

                        {/* Coluna da Direita: Painel de Resultados & Economia */}
                        <div className={styles.rightCol}>

                            {/* 1. Faixa de KPIs do Cenário */}
                            <div className={styles.kpiStrip}>

                                {/* Lucro Total Estimado */}
                                <div className={styles.kpi}>
                                    <div className={styles.kpiTop}>
                                        <span className={styles.kpiLabel}>Lucro Líquido (Mês)</span>
                                        <span className={cn(
                                            styles.metricBadge,
                                            simulation.netProfit >= 0 ? styles.metricBadgePositive : styles.metricBadgeNegative
                                        )}>
                                            <AnimatedValue
                                                value={simulation.marginPct}
                                                reduced={reducedMotion}
                                                format={(v) => `${v.toFixed(1)}% margem`}
                                            />
                                        </span>
                                    </div>
                                    <div className={cn(
                                        styles.kpiValue,
                                        simulation.netProfit >= 0 ? styles.kpiValuePositive : styles.kpiValueNegative
                                    )}>
                                        <AnimatedValue
                                            value={simulation.netProfit}
                                            reduced={reducedMotion}
                                            format={(v) => formatCurrency(v)}
                                        />
                                    </div>
                                    <p className={styles.kpiSub}>
                                        Receita: <AnimatedValue
                                            value={simulation.grossRevenue}
                                            reduced={reducedMotion}
                                            format={(v) => formatCurrency(v)}
                                        />
                                    </p>
                                </div>

                                {/* Lucro Unitário por Venda */}
                                <div className={styles.kpi}>
                                    <div className={styles.kpiTop}>
                                        <span className={styles.kpiLabel}>Lucro por Unidade</span>
                                    </div>
                                    <div className={cn(
                                        styles.kpiValue,
                                        simulation.profitPerUnit >= 0 ? styles.kpiValuePositive : styles.kpiValueNegative
                                    )}>
                                        <AnimatedValue
                                            value={simulation.profitPerUnit}
                                            reduced={reducedMotion}
                                            format={(v) => formatCurrency(v)}
                                        />
                                    </div>
                                    <p className={styles.kpiSub}>
                                        Custo total: <AnimatedValue
                                            value={simulation.costPerUnit}
                                            reduced={reducedMotion}
                                            format={(v) => `${formatCurrency(v)}/un`}
                                        />
                                    </p>
                                </div>

                                {/* Ponto de Equilíbrio */}
                                <div className={styles.kpi}>
                                    <div className={styles.kpiTop}>
                                        <span className={styles.kpiLabel}>Break-Even Point</span>
                                    </div>
                                    <div className={styles.kpiValue}>
                                        <AnimatedValue
                                            value={simulation.breakEven}
                                            reduced={reducedMotion}
                                            format={(v) => Math.round(v).toString()}
                                        /> <span className={styles.kpiUnit}>unidades</span>
                                    </div>
                                    <p className={styles.kpiSub}>
                                        Mínimo para zerar custos
                                    </p>
                                </div>

                                {/* Receita Projetada Anual */}
                                <div className={styles.kpi}>
                                    <div className={styles.kpiTop}>
                                        <span className={styles.kpiLabel}>Receita Anualizada</span>
                                    </div>
                                    <div className={styles.kpiValue}>
                                        <AnimatedValue
                                            value={simulation.annualRevenue}
                                            reduced={reducedMotion}
                                            format={(v) => formatCurrency(v)}
                                        />
                                    </div>
                                    <p className={styles.kpiSub}>
                                        Projeção 12m (<AnimatedValue
                                            value={simulation.volume * 12}
                                            reduced={reducedMotion}
                                            format={(v) => Math.round(v).toString()}
                                        /> un)
                                    </p>
                                </div>

                            </div>

                            {/* 2. Seletor de Marketplace & Comparador */}
                            <section className={styles.panel}>
                                <div className={styles.channelHead}>
                                    <div className={styles.channelHeadText}>
                                        <h3 className={styles.sectionTitle}>
                                            <Store className={styles.sectionIcon} aria-hidden="true" />
                                            <span>Canal de Venda & Marketplace</span>
                                        </h3>
                                        <p className={styles.channelMeta}>
                                            Taxas aplicadas: {simulation.resolvedComm.appliedRule ? (
                                                <>
                                                    Comissão {simulation.resolvedComm.commissionPercent}%
                                                    {simulation.resolvedComm.fixedFee > 0 && ` + R$ ${simulation.resolvedComm.fixedFee.toFixed(2)}`}
                                                    {simulation.resolvedComm.pixSubsidyPercent > 0 && ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados`}
                                                    {simulation.activePrice > 0 && ` (${simulation.resolvedComm.effectiveRatePercent.toFixed(1)}% efetiva)`}
                                                </>
                                            ) : (
                                                <>Comissão {simulation.resolvedComm.commissionPercent.toFixed(1)}%</>
                                            )} • {simulation.resolvedFreight.isRuleApplied
                                                ? simulation.resolvedFreight.belowFreeShippingMinPrice
                                                    ? "Frete Peso (< R$ 79 — isento)"
                                                    : `Frete por Peso (${selectedBilledWeightKg} kg — ${formatCurrency(simulation.resolvedFreight.amount)}/un)`
                                                : `Frete ${(freightRate * 100).toFixed(1)}%`}
                                        </p>
                                    </div>

                                    {/* Botão Comparar */}
                                    <button
                                        type="button"
                                        aria-pressed={isCompareMode}
                                        onClick={() => setIsCompareMode(!isCompareMode)}
                                        className={cn(styles.compareButton, isCompareMode && styles.compareButtonActive)}
                                    >
                                        <Scale aria-hidden="true" />
                                        <span>{isCompareMode ? "Ocultar Comparativo" : "Comparar Todos os Canais"}</span>
                                    </button>
                                </div>

                                {/* Botões dos Canais */}
                                <div className={styles.channelGrid} role="group" aria-label="Canal de venda">
                                    {MARKETPLACE_OPTIONS.map(mkt => {
                                        const isSelected = marketplace === mkt.id
                                        return (
                                            <button
                                                key={mkt.id}
                                                type="button"
                                                aria-pressed={isSelected}
                                                title={mkt.label}
                                                onClick={() => setMarketplace(mkt.id)}
                                                className={cn(styles.channelButton, isSelected && styles.channelButtonActive)}
                                            >
                                                {mkt.logo ? (
                                                    <Image
                                                        src={mkt.logo}
                                                        alt={mkt.label}
                                                        width={90}
                                                        height={24}
                                                        className={styles.channelLogo}
                                                    />
                                                ) : (
                                                    <span>{mkt.label}</span>
                                                )}
                                            </button>
                                        )
                                    })}
                                </div>

                                {/* Comparador Expandido */}
                                <AnimatePresence initial={false}>
                                    {isCompareMode && (
                                        <motion.div
                                            key="compare-box"
                                            className={styles.compareBox}
                                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.985 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.99 }}
                                            transition={reducedMotion ? { duration: 0 } : { duration: 0.34, ease: SIM_EASE }}
                                        >
                                            <div className={styles.compareHead}>
                                                <h4 className={styles.compareTitle}>Matriz Comparativa de Lucratividade</h4>
                                                <span className={styles.compareMeta}>
                                                    Preço: <AnimatedValue
                                                        value={simulation.activePrice}
                                                        reduced={reducedMotion}
                                                        format={(v) => formatCurrency(v)}
                                                    /> ({volume} un)
                                                </span>
                                            </div>

                                            <div className={styles.compareGrid}>
                                                {compareSimulations.map(({ id: mkt, simulation: mktSim }) => (
                                                    <CompareCell
                                                        key={mkt}
                                                        mkt={mkt}
                                                        simulation={mktSim}
                                                        active={marketplace === mkt}
                                                        reduced={reducedMotion}
                                                    />
                                                ))}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </section>

                            {/* 3. Detalhamento de Custos (Waterfall Progress Breakdown) */}
                            <section className={styles.panel}>
                                <div className={styles.breakdownHead}>
                                    <h3 className={styles.sectionTitle}>
                                        <SlidersHorizontal className={styles.sectionIcon} aria-hidden="true" />
                                        <span>Composição e Detalhamento da Receita</span>
                                    </h3>
                                    <span className={styles.totalCosts}>
                                        Total Custos: <strong>
                                            <AnimatedValue
                                                value={simulation.totalCosts}
                                                reduced={reducedMotion}
                                                format={(v) => formatCurrency(v)}
                                            />
                                        </strong>
                                    </span>
                                </div>

                                <div className={styles.breakdownList}>
                                    {breakdownItems.map((item, idx) => (
                                        <BreakdownRow
                                            key={idx}
                                            label={item.label}
                                            value={item.value}
                                            fillClassName={item.fillClassName}
                                            isCredit={item.isCredit}
                                            grossRevenue={simulation.grossRevenue}
                                            reduced={reducedMotion}
                                        />
                                    ))}

                                    <div className={styles.resultRow}>
                                        <span className={styles.resultLabel}>Margem Líquida Final (Resultado)</span>
                                        <span className={cn(
                                            styles.resultValue,
                                            simulation.netProfit >= 0 ? styles.resultPositive : styles.resultNegative
                                        )}>
                                            <AnimatedValue
                                                value={simulation.netProfit}
                                                reduced={reducedMotion}
                                                format={(v) => formatCurrency(v)}
                                            /> (<AnimatedValue
                                                value={simulation.marginPct}
                                                reduced={reducedMotion}
                                                format={(v) => `${v.toFixed(1)}%`}
                                            />)
                                        </span>
                                    </div>
                                </div>
                            </section>

                        </div>

                    </div>
                </div>

                <DialogFooter className={styles.footer}>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className={styles.buttonGhost}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className={styles.buttonPrimary}
                    >
                        Salvar e Aplicar na Luneta
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
