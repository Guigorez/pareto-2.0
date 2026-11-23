'use client'

import React, { useState, useMemo, useEffect, useCallback } from "react"
import Image from "next/image"
import { motion } from "framer-motion"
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
import { Input } from "@/components/ui/input"
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MarginBadge } from "@/components/ui/margin-badge"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { resolveMarketplaceCommission, estimateMarketplaceTargetPrice, type MarketplaceConfig } from "@/lib/marketplace-rules"

const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

const MARKETPLACE_OPTIONS = [
    { id: 'GERAL', label: 'Geral / ERP', logo: undefined, activeStyles: 'bg-zinc-100 dark:bg-zinc-800 border-zinc-900 dark:border-zinc-100 text-foreground ring-2 ring-zinc-500/20 font-bold', bg: 'hover:border-zinc-500' },
    { id: 'ML', label: 'Mercado Livre', logo: '/logos/mercado-libre.svg', activeStyles: 'bg-yellow-500/10 dark:bg-yellow-500/20 border-yellow-500 text-yellow-900 dark:text-yellow-200 ring-2 ring-yellow-500/30 font-bold', bg: 'hover:border-yellow-500' },
    { id: 'SHOPEE', label: 'Shopee', logo: '/logos/shopee.svg', activeStyles: 'bg-orange-500/10 dark:bg-orange-500/20 border-orange-500 text-orange-900 dark:text-orange-200 ring-2 ring-orange-500/30 font-bold', bg: 'hover:border-orange-500' },
    { id: 'AMAZON', label: 'Amazon', logo: '/logos/amazon.svg', activeStyles: 'bg-amber-500/10 dark:bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/30 font-bold', bg: 'hover:border-amber-500' },
    { id: 'MAGALU', label: 'Magalu', logo: '/logos/magalu.svg', activeStyles: 'bg-blue-500/10 dark:bg-blue-500/20 border-blue-500 text-blue-900 dark:text-blue-200 ring-2 ring-blue-500/30 font-bold', bg: 'hover:border-blue-500' },
    { id: 'SITE', label: 'Site', logo: '/logos/site.svg', activeStyles: 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/30 font-bold', bg: 'hover:border-emerald-500' },
    { id: 'TIKTOK', label: 'TikTok', logo: '/logos/tiktok.svg', activeStyles: 'bg-zinc-500/10 dark:bg-zinc-500/20 border-zinc-700 text-zinc-900 dark:text-zinc-100 ring-2 ring-zinc-500/30 font-bold', bg: 'hover:border-zinc-700' },
] as const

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
    initialMarketplaceId?: string
    lockMarketplace?: boolean
}

export function GoalMarginSimulator({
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
    const [price, setPrice] = useState<number>(0)
    const [volume, setVolume] = useState<number>(volumeGoal || 100)
    const [cmv, setCmv] = useState<number>(initialCost || 0)
    const [taxCredit, setTaxCredit] = useState<number>(initialTaxCredit || 0)
    const [taxCreditOverride, setTaxCreditOverride] = useState<number | null>(null)
    const [ads, setAds] = useState<number>(0)
    const [otherCosts, setOtherCosts] = useState<number>(0)
    const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU' | 'SITE' | 'TIKTOK'>(initialMkt)
    const [isCompareMode, setIsCompareMode] = useState(false)
    const [inputType, setInputType] = useState<'price' | 'margin'>('margin')
    const [marginInput, setMarginInput] = useState<number>(currentMargin)

    const [comboboxOpen, setComboboxOpen] = useState(false)
    const [productName, setProductName] = useState(initialProductName)
    const [selectedSku, setSelectedSku] = useState<string | null>(initialSku)

    const { data: inventory = [], isLoading } = useInventory(200)
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    // Reseta o estado quando abre o modal com um novo produto
    useEffect(() => {
        if (isOpen) {
            setProductName(initialProductName || "")
            setSelectedSku(initialSku || null)
            setVolume(volumeGoal > 0 ? volumeGoal : 100)
            setCmv(initialCost || 0)
            setTaxCredit(initialTaxCredit || 0)
            setTaxCreditOverride(null)
            setMarginInput(currentMargin || 20)
            setInputType('margin')
            setMarketplace(initialMkt)
            setAds(0)
            setOtherCosts(0)
            setIsCompareMode(false)
        }
    }, [isOpen, initialProductName, initialSku, volumeGoal, initialCost, initialTaxCredit, currentMargin, initialMkt])

    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {}
        catalogData.forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    const selectedTaxCredit = useMemo(() => {
        if (!selectedSku) return null
        const currentItem = inventory.find(i => i.material_id.toString() === selectedSku)
        const skuToLook = currentItem?.sku?.trim() || selectedSku
        return taxCreditMap[skuToLook] ?? null
    }, [selectedSku, inventory, taxCreditMap])

    const effectiveTaxCredit = selectedSku
        ? (taxCreditOverride ?? selectedTaxCredit ?? taxCredit)
        : taxCredit

    // Helper para obter configuração e taxas de qualquer marketplace
    const getMarketplaceConfig = useCallback((mkt: string) => {
        const upperK = mkt.toUpperCase()
        const KEY_MAP: Record<string, string> = {
            'ML': 'ML',
            'MERCADOLIVRE': 'ML',
            'SHOPEE': 'SHOPEE',
            'SHOP': 'SHOPEE',
            'AMAZON': 'AMAZON',
            'AMZ': 'AMAZON',
            'MAGALU': 'MAGALU',
            'MGL': 'MAGALU',
            'SITE': 'SITE',
            'TIKTOK': 'TIKTOK',
            'TIK TOK': 'TIKTOK',
        }
        const mapped = KEY_MAP[upperK] || upperK
        const mktKey = Object.keys(marketplaceConfigs || {}).find(k => {
            const uk = k.toUpperCase()
            if (mapped === 'ML') return uk === 'ML' || uk.includes('MERCADO')
            if (mapped === 'MAGALU') return uk === 'MAGALU' || uk.includes('MAGAZINE')
            return uk === mapped
        })
        const config = mktKey ? (marketplaceConfigs || {})[mktKey] : undefined

        let fallbackCommission = (configs.commission_percent || 0)
        const fallbackFreight = (configs.freight_percent || 0)

        if (config?.commission !== undefined) {
            fallbackCommission = config.commission
        } else {
            switch (mapped) {
                case 'ML': fallbackCommission = 16; break
                case 'SHOPEE': fallbackCommission = 18; break
                case 'AMAZON': fallbackCommission = 12; break
                case 'MAGALU': fallbackCommission = 15; break
                case 'SITE': fallbackCommission = 5; break
                case 'TIKTOK': fallbackCommission = 10; break
            }
        }

        const freightRate = (config?.freight !== undefined ? config.freight : fallbackFreight) / 100

        return {
            config,
            fallbackCommission,
            freightRate,
        }
    }, [configs, marketplaceConfigs])

    const currentMktData = useMemo(() => getMarketplaceConfig(marketplace), [marketplace, getMarketplaceConfig])
    const freightRate = currentMktData.freightRate
    const taxRate = (configs.tax_percent || 0) / 100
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
        })

        return targetPrice > 0 ? Number(targetPrice.toFixed(2)) : price
    }, [inputType, marginInput, volume, cmv, logisticsPerUnit, effectiveTaxCredit, ads, otherCosts, freightRate, taxRate, price, currentMktData])

    // Matemática do Simulador
    const simulation = useMemo(() => {
        const activePrice = inputType === 'margin' ? calculatedPrice : price
        const grossRevenue = volume * activePrice
        const annualRevenue = grossRevenue * 12

        // Resolve regras completas do marketplace (faixas, taxa fixa, subsídio pix)
        const resolvedComm = resolveMarketplaceCommission(
            activePrice,
            currentMktData.config,
            currentMktData.fallbackCommission
        )

        // Custos e Créditos
        const totalCmv = cmv * volume
        const commissionCost = resolvedComm.totalFeeAmount * volume
        const freightCost = grossRevenue * freightRate
        const logisticsCost = volume * logisticsPerUnit
        const taxCost = grossRevenue * taxRate
        const adsCost = ads
        const otherCostTotal = otherCosts
        const totalTaxCredit = effectiveTaxCredit * volume

        const totalCosts = totalCmv + commissionCost + freightCost + logisticsCost + taxCost + adsCost + otherCostTotal
        const netProfit = grossRevenue - totalCosts + totalTaxCredit

        const marginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0
        const breakEven = activePrice > 0 ? Math.ceil((totalCosts - totalTaxCredit) / activePrice) : 0

        // Economia Unitária (Por venda)
        const revenuePerUnit = activePrice
        const costPerUnit = volume > 0 ? totalCosts / volume : 0
        const profitPerUnit = revenuePerUnit - costPerUnit + effectiveTaxCredit

        return {
            volume,
            activePrice,
            grossRevenue,
            annualRevenue,
            totalCmv,
            commissionCost,
            freightCost,
            logisticsCost,
            taxCost,
            adsCost,
            otherCostTotal,
            totalTaxCredit,
            totalCosts,
            netProfit,
            marginPct,
            breakEven,
            revenuePerUnit,
            costPerUnit,
            profitPerUnit,
            resolvedComm,
        }
    }, [calculatedPrice, price, inputType, volume, cmv, ads, otherCosts, freightRate, taxRate, logisticsPerUnit, effectiveTaxCredit, currentMktData])

    const handleSave = () => {
        const finalMargin = inputType === 'margin' ? marginInput : simulation.marginPct
        onSave(Number(finalMargin.toFixed(2)))
        onOpenChange(false)
    }

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-5xl md:max-w-6xl w-[95vw] max-h-[92vh] overflow-y-auto bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-2xl p-6">
                <DialogHeader className="space-y-1 pb-1">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                                <Scale className="h-4 w-4 text-indigo-500" />
                                <span>Simulador de Viabilidade & Margem</span>
                                {weekNumber ? (
                                    <Badge variant="secondary" size="sm" className="ml-1 font-mono tabular-nums">
                                        Semana {weekNumber}
                                    </Badge>
                                ) : null}
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                                Ajuste os parâmetros econômicos do produto e simule o impacto das margens por canal de venda.
                            </DialogDescription>
                        </div>

                        {/* Badges de Parâmetros Globais */}
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                            <div className="px-2.5 py-1 bg-zinc-100/80 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center gap-1.5">
                                <span className="text-muted-foreground text-[11px]">Impostos:</span>
                                <span className="font-mono font-semibold tabular-nums text-foreground text-[11px]">{(taxRate * 100).toFixed(1)}%</span>
                            </div>
                            <div className="px-2.5 py-1 bg-zinc-100/80 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg flex items-center gap-1.5">
                                <span className="text-muted-foreground text-[11px]">Logística:</span>
                                <span className="font-mono font-semibold tabular-nums text-foreground text-[11px]">{formatCurrency(logisticsPerUnit)}/un</span>
                            </div>
                        </div>
                    </div>
                </DialogHeader>

                {/* ── Grid Principal: 2 Colunas ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 my-2">

                    {/* Coluna da Esquerda (4 cols): Inputs de Modelagem */}
                    <div className="lg:col-span-4 space-y-4">

                        {/* Card: Seleção de Produto */}
                        <div className="card-surface-elevated bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 space-y-3">
                            <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
                                <Package className="w-3.5 h-3.5 text-indigo-500" />
                                <span>1. Produto Base</span>
                            </h3>

                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Buscar no Inventário / Catálogo</Label>
                                <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={comboboxOpen}
                                            className="w-full justify-between h-8 px-3 text-xs bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800 text-foreground font-normal cursor-pointer"
                                        >
                                            <span className="truncate">
                                                {productName ? productName : isLoading ? "Carregando produtos..." : "Selecionar produto..."}
                                            </span>
                                            <ChevronDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 z-[100]" align="start">
                                        <Command className="w-full bg-transparent">
                                            <CommandInput 
                                                placeholder="Buscar por nome ou SKU..." 
                                                className="h-8 text-xs border-none focus:ring-0 text-foreground placeholder:text-muted-foreground" 
                                            />
                                            <CommandList className="max-h-56 overflow-y-auto">
                                                <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">Nenhum produto encontrado.</CommandEmpty>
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
                                                            className="cursor-pointer text-xs"
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-3.5 w-3.5 shrink-0",
                                                                    selectedSku === item.material_id.toString() ? "opacity-100 text-indigo-500" : "opacity-0"
                                                                )}
                                                            />
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="font-semibold truncate text-foreground">
                                                                    {item.product_name || `Produto ${item.material_id}`}
                                                                </span>
                                                                {item.sku && (
                                                                    <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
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
                                <p className="text-[10px] text-muted-foreground leading-tight">
                                    Preenche automaticamente CMV base e crédito de ICMS vinculado ao produto.
                                </p>
                            </div>
                        </div>

                        {/* Card: Pricing e Volume */}
                        <div className="card-surface-elevated bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
                                    <DollarSign className="w-3.5 h-3.5 text-indigo-500" />
                                    <span>2. Preço & Volume</span>
                                </h3>

                                <SegmentedControl
                                    size="xs"
                                    layoutId="margin-sim-input-mode"
                                    value={inputType}
                                    onChange={(val) => {
                                        if (val === 'price') {
                                            setPrice(Number(calculatedPrice.toFixed(2)))
                                            setInputType('price')
                                        } else {
                                            setMarginInput(Number(simulation.marginPct.toFixed(1)))
                                            setInputType('margin')
                                        }
                                    }}
                                    items={[
                                        { id: 'price', label: 'Preço' },
                                        { id: 'margin', label: 'Margem %' },
                                    ]}
                                />
                            </div>

                            <div className="space-y-3">
                                {/* Input Preço ou Margem */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        {inputType === 'price' ? 'Preço de Venda Unitário' : 'Margem Alvo Desejada (%)'}
                                    </Label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono font-semibold">
                                            {inputType === 'price' ? 'R$' : '%'}
                                        </span>
                                        <Input 
                                            type="number"
                                            step="0.01"
                                            value={inputType === 'price' ? price : marginInput}
                                            onChange={(e) => {
                                                const val = Number(e.target.value)
                                                if (inputType === 'price') setPrice(val)
                                                else setMarginInput(val)
                                            }}
                                            className="pl-9 h-8 text-xs font-mono font-semibold tabular-nums bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800" 
                                        />
                                    </div>
                                </div>

                                {/* Input Volume */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Volume de Vendas Mensal Estimado</Label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono font-semibold">
                                            UN
                                        </span>
                                        <Input 
                                            type="number"
                                            value={volume}
                                            onChange={(e) => setVolume(Number(e.target.value))}
                                            className="pl-9 h-8 text-xs font-mono font-semibold tabular-nums bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800" 
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Card: Custos da Mercadoria & Operação */}
                        <div className="card-surface-elevated bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 space-y-3">
                            <h3 className="font-semibold text-xs text-foreground flex items-center gap-2">
                                <Boxes className="w-3.5 h-3.5 text-indigo-500" />
                                <span>3. Custos & Deduções</span>
                            </h3>

                            <div className="grid grid-cols-2 gap-2.5">
                                {/* CMV */}
                                <div className="space-y-1.5">
                                    <Label className="text-[11px] text-muted-foreground">Custo Unit. (CMV)</Label>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                                        <Input 
                                            type="number"
                                            step="0.01"
                                            value={cmv}
                                            onChange={(e) => setCmv(Number(e.target.value))}
                                            className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800" 
                                        />
                                    </div>
                                </div>

                                {/* Crédito ICMS */}
                                <div className="space-y-1.5">
                                    <Label className="text-[11px] text-emerald-600 dark:text-emerald-400">Créd. ICMS (Unit.)</Label>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-emerald-600 dark:text-emerald-400 text-xs font-mono">R$</span>
                                        <Input 
                                            type="number"
                                            step="0.01"
                                            value={effectiveTaxCredit}
                                            onChange={(e) => {
                                                const value = Number(e.target.value)
                                                if (selectedSku) setTaxCreditOverride(value)
                                                else setTaxCredit(value)
                                            }}
                                            className="pl-8 h-8 text-xs font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#131316] border-emerald-500/30" 
                                        />
                                    </div>
                                </div>

                                {/* ADS */}
                                <div className="space-y-1.5">
                                    <Label className="text-[11px] text-muted-foreground">Invest. ADS (Total)</Label>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                                        <Input 
                                            type="number"
                                            value={ads}
                                            onChange={(e) => setAds(Number(e.target.value))}
                                            className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800" 
                                        />
                                    </div>
                                </div>

                                {/* Outros Custos */}
                                <div className="space-y-1.5">
                                    <Label className="text-[11px] text-muted-foreground">Outros Custos (Tot.)</Label>
                                    <div className="relative">
                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs font-mono">R$</span>
                                        <Input 
                                            type="number"
                                            value={otherCosts}
                                            onChange={(e) => setOtherCosts(Number(e.target.value))}
                                            className="pl-8 h-8 text-xs font-mono tabular-nums bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800" 
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                    </div>

                    {/* Coluna da Direita (8 cols): Painel de Resultados & Economia */}
                    <div className="lg:col-span-8 space-y-4">

                        {/* 1. Hero KPI Cards do Cenário */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">

                            {/* Lucro Total Estimado */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-3.5 space-y-1 relative overflow-hidden">
                                <div className="flex justify-between items-start gap-1">
                                    <span className="text-[11px] font-medium text-muted-foreground">Lucro Líquido (Mês)</span>
                                    <MarginBadge value={simulation.marginPct} suffix="% margem" />
                                </div>
                                <div className={cn(
                                    "text-lg font-semibold font-mono tabular-nums pt-1",
                                    simulation.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                )}>
                                    {formatCurrency(simulation.netProfit)}
                                </div>
                                <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                    Receita: {formatCurrency(simulation.grossRevenue)}
                                </p>
                            </div>

                            {/* Lucro Unitário por Venda */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-3.5 space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Lucro por Unidade</span>
                                <div className={cn(
                                    "text-lg font-semibold font-mono tabular-nums pt-1",
                                    simulation.profitPerUnit >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400"
                                )}>
                                    {formatCurrency(simulation.profitPerUnit)}
                                </div>
                                <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                    Custo total: {formatCurrency(simulation.costPerUnit)}/un
                                </p>
                            </div>

                            {/* Ponto de Equilíbrio */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-3.5 space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Break-Even Point</span>
                                <div className="text-lg font-semibold font-mono text-foreground tabular-nums pt-1">
                                    {simulation.breakEven} <span className="text-xs font-sans font-normal text-muted-foreground">unidades</span>
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    Mínimo para zerar custos
                                </p>
                            </div>

                            {/* Receita Projetada Anual */}
                            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-3.5 space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Receita Anualizada</span>
                                <div className="text-lg font-semibold font-mono text-foreground tabular-nums pt-1">
                                    {formatCurrency(simulation.annualRevenue)}
                                </div>
                                <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
                                    Projeção 12m ({simulation.volume * 12} un)
                                </p>
                            </div>

                        </div>

                        {/* 2. Seletor de Marketplace & Comparador */}
                        <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div>
                                    <h3 className="text-xs font-semibold text-foreground flex items-center gap-2">
                                        <Store className="w-3.5 h-3.5 text-indigo-500" />
                                        <span>Canal de Venda & Marketplace</span>
                                    </h3>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Taxas aplicadas: {simulation.resolvedComm.appliedRule ? (
                                            <>
                                                Comissão {simulation.resolvedComm.commissionPercent}%
                                                {simulation.resolvedComm.fixedFee > 0 && ` + R$ ${simulation.resolvedComm.fixedFee.toFixed(2)}`}
                                                {simulation.resolvedComm.pixSubsidyPercent > 0 && ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados`}
                                                {simulation.activePrice > 0 && ` (${simulation.resolvedComm.effectiveRatePercent.toFixed(1)}% efetiva)`}
                                            </>
                                        ) : (
                                            <>Comissão {simulation.resolvedComm.commissionPercent.toFixed(1)}%</>
                                        )} • Frete {(freightRate * 100).toFixed(1)}%
                                    </p>
                                </div>

                                {/* Botão Comparar */}
                                <Button
                                    type="button"
                                    variant={isCompareMode ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => setIsCompareMode(!isCompareMode)}
                                    className="h-8 gap-1.5 text-xs cursor-pointer self-start sm:self-auto"
                                >
                                    <Scale className="w-3.5 h-3.5" />
                                    <span>{isCompareMode ? "Ocultar Comparativo" : "Comparar Todos os Canais"}</span>
                                </Button>
                            </div>

                            {/* Botões dos Canais */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2">
                                {MARKETPLACE_OPTIONS.map(mkt => {
                                    const isSelected = marketplace === mkt.id
                                    return (
                                        <BareButton
                                            key={mkt.id}
                                            type="button"
                                            onClick={() => setMarketplace(mkt.id)}
                                            className={cn(
                                                "h-8 px-2.5 rounded-lg border text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer",
                                                isSelected
                                                    ? mkt.activeStyles
                                                    : "bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800 text-muted-foreground hover:text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-900/50",
                                                mkt.bg
                                            )}
                                        >
                                            {mkt.logo ? (
                                                <Image
                                                    src={mkt.logo} 
                                                    alt={mkt.label} 
                                                    width={90}
                                                    height={24}
                                                    className="h-5 w-auto max-w-[85px] object-contain transition-transform duration-200" 
                                                />
                                            ) : (
                                                <span>{mkt.label}</span>
                                            )}
                                        </BareButton>
                                    )
                                })}
                            </div>

                            {/* Comparador Expandido */}
                            {isCompareMode && (
                                <div className="card-surface-elevated p-3.5 bg-zinc-50/60 dark:bg-[#18181b] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5 animate-in slide-in-from-top-2 duration-300">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-semibold text-foreground">Matriz Comparativa de Lucratividade</h4>
                                        <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                                            Preço: {formatCurrency(simulation.activePrice)} ({volume} un)
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2">
                                        {['GERAL', 'ML', 'SHOPEE', 'AMAZON', 'MAGALU', 'SITE', 'TIKTOK'].map(mkt => {
                                            const mktData = getMarketplaceConfig(mkt)
                                            const mktComm = resolveMarketplaceCommission(simulation.activePrice, mktData.config, mktData.fallbackCommission)
                                            const gRev = volume * simulation.activePrice
                                            const cCost = mktComm.totalFeeAmount * volume
                                            const fCost = gRev * mktData.freightRate
                                            const tCmv = cmv * volume
                                            const tLog = volume * logisticsPerUnit
                                            const tTax = gRev * taxRate
                                            const tOther = ads + otherCosts
                                            const tCredit = effectiveTaxCredit * volume

                                            const totalC = tCmv + cCost + fCost + tLog + tTax + tOther
                                            const nProfit = gRev - totalC + tCredit
                                            const mPct = gRev > 0 ? (nProfit / gRev) * 100 : 0

                                            return (
                                                <div 
                                                    key={mkt} 
                                                    className={cn(
                                                        "p-2.5 rounded-lg border text-xs space-y-1",
                                                        marketplace === mkt
                                                            ? "bg-white dark:bg-[#131316] border-indigo-500/40 ring-1 ring-inset ring-indigo-500/20"
                                                            : "bg-white/70 dark:bg-[#131316]/60 border-zinc-200/80 dark:border-zinc-800/80"
                                                    )}
                                                >
                                                    <div className="flex justify-between items-center text-[11px] font-medium text-muted-foreground">
                                                        <span>{mkt}</span>
                                                        <span className={cn("font-mono tabular-nums font-semibold", mPct >= 15 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>{mPct.toFixed(1)}%</span>
                                                    </div>
                                                    <div className={cn("font-mono font-semibold tabular-nums text-xs truncate", nProfit >= 0 ? "text-foreground" : "text-rose-600 dark:text-rose-400")}>
                                                        {formatCurrency(nProfit)}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground font-mono tabular-nums">
                                                        Taxas: {((mktComm.effectiveRatePercent / 100 + mktData.freightRate) * 100).toFixed(0)}%
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 3. Detalhamento de Custos (Waterfall Progress Breakdown) */}
                        <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-semibold text-foreground flex items-center gap-2">
                                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                                    <span>Composição e Detalhamento da Receita</span>
                                </h3>
                                <span className="text-xs font-mono font-semibold tabular-nums text-foreground">
                                    Total Custos: <strong className="text-rose-600 dark:text-rose-400">{formatCurrency(simulation.totalCosts)}</strong>
                                </span>
                            </div>

                            <div className="space-y-3 pt-1 text-xs">
                                {[
                                    { 
                                        label: simulation.resolvedComm.appliedRule && (simulation.resolvedComm.fixedFee > 0 || simulation.resolvedComm.pixSubsidyPercent > 0)
                                            ? `Comissão do Canal (${simulation.resolvedComm.commissionPercent}% + R$ ${simulation.resolvedComm.fixedFee.toFixed(0)}${simulation.resolvedComm.pixSubsidyPercent > 0 ? ` + ${simulation.resolvedComm.pixSubsidyPercent}% Afiliados` : ''})`
                                            : `Comissão do Canal (${simulation.resolvedComm.commissionPercent.toFixed(1)}%)`,
                                        value: simulation.commissionCost, 
                                        color: "bg-rose-500" 
                                    },
                                    { label: `Frete Retido (${(freightRate * 100).toFixed(1)}%)`, value: simulation.freightCost, color: "bg-amber-500" },
                                    { label: `Tributos & Impostos (${(taxRate * 100).toFixed(1)}%)`, value: simulation.taxCost, color: "bg-orange-500" },
                                    { label: 'Custo da Mercadoria (CMV)', value: simulation.totalCmv, color: "bg-zinc-600 dark:bg-zinc-400" },
                                    { label: 'Investimento em Tráfego (ADS)', value: simulation.adsCost, color: "bg-blue-500" },
                                    { label: 'Manuseio e Logística de Pedidos', value: simulation.logisticsCost, color: "bg-indigo-500" },
                                    { label: 'Outros Custos Fixos/Operacionais', value: simulation.otherCostTotal, color: "bg-zinc-400" },
                                    { label: 'Crédito de ICMS (Abatimento)', value: simulation.totalTaxCredit, isCredit: true, color: "bg-emerald-500" }
                                ].map((item, idx) => {
                                    const percentOfRevenue = simulation.grossRevenue > 0 ? (Math.abs(item.value) / simulation.grossRevenue) * 100 : 0

                                    return (
                                        <div key={idx} className="space-y-1">
                                            <div className="flex justify-between items-center">
                                                <span className={cn("font-medium text-[11px]", item.isCredit ? "text-emerald-700 dark:text-emerald-300 font-semibold" : "text-muted-foreground")}>
                                                    {item.label}
                                                </span>
                                                <div className="flex items-center gap-2 font-mono tabular-nums">
                                                    <span className="text-[10px] text-muted-foreground">({percentOfRevenue.toFixed(1)}%)</span>
                                                    <span className={cn("font-semibold text-xs", item.isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                                                        {item.isCredit ? "+" : "-"}{formatCurrency(item.value)}
                                                    </span>
                                                </div>
                                            </div>

                                            {!item.isCredit && (
                                                <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                                    <motion.div 
                                                        initial={{ width: 0 }}
                                                        animate={{ width: `${Math.min(100, percentOfRevenue)}%` }}
                                                        transition={{ duration: 0.4, ease: 'easeOut' }}
                                                        className={cn("h-full rounded-full", item.color)} 
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}

                                <div className="pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex justify-between items-center font-semibold text-xs sm:text-sm">
                                    <span className="text-foreground">Margem Líquida Final (Resultado)</span>
                                    <span className={cn("font-mono text-sm sm:text-base tabular-nums", simulation.netProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                                        {formatCurrency(simulation.netProfit)} ({simulation.marginPct.toFixed(1)}%)
                                    </span>
                                </div>
                            </div>
                        </div>

                    </div>

                </div>

                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-4">
                    <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={() => onOpenChange(false)}
                        className="h-8 px-3 text-xs font-medium rounded-lg cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button 
                        type="button" 
                        size="sm" 
                        onClick={handleSave} 
                        className="h-8 px-3.5 text-xs font-medium rounded-lg gap-1.5 cursor-pointer"
                    >
                        Salvar e Aplicar na Luneta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
