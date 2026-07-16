'use client'

import React, { useState, useMemo, useEffect, useCallback } from "react"
import { motion } from "framer-motion"
import { ChevronDown, Check } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"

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
    // Estado do formulário (inicializado com as props da luneta)
    const [price, setPrice] = useState<number>(0)
    const [volume, setVolume] = useState<number>(volumeGoal || 100)
    const [cmv, setCmv] = useState<number>(initialCost || 0)
    const [taxCredit, setTaxCredit] = useState<number>(initialTaxCredit || 0)
    const [ads, setAds] = useState<number>(0)
    const [otherCosts, setOtherCosts] = useState<number>(0)
    
    // Mapeia mgl para MAGALU, etc.
    const initialMkt = useMemo(() => {
        const id = (initialMarketplaceId || '').toUpperCase()
        if (id === 'ML' || id === 'MELI') return 'ML'
        if (id === 'SHOPEE' || id === 'SHOP' || id === 'SHO') return 'SHOPEE'
        if (id === 'AMAZON' || id === 'AMZN' || id === 'AMZ') return 'AMAZON'
        if (id === 'MAGALU' || id === 'MGL') return 'MAGALU'
        return 'GERAL'
    }, [initialMarketplaceId])

    const [marketplace, setMarketplace] = useState<'GERAL' | 'ML' | 'SHOPEE' | 'AMAZON' | 'MAGALU'>(initialMkt)
    const [isCompareMode, setIsCompareMode] = useState(false)
    const [inputType, setInputType] = useState<'price' | 'margin'>('margin')
    const [marginInput, setMarginInput] = useState<number>(currentMargin)

    const [comboboxOpen, setComboboxOpen] = useState(false)
    const [productName, setProductName] = useState(initialProductName)
    const [selectedSku, setSelectedSku] = useState<string | null>(initialSku)

    // Reseta o estado quando abre o modal com um novo produto
    useEffect(() => {
        if (isOpen) {
            setProductName(initialProductName)
            setSelectedSku(initialSku)
            setVolume(volumeGoal)
            setCmv(initialCost)
            setTaxCredit(initialTaxCredit)
            setMarginInput(currentMargin)
            setInputType('margin')
            setMarketplace(initialMkt)
        }
    }, [isOpen, initialProductName, initialSku, volumeGoal, initialCost, initialTaxCredit, currentMargin, initialMkt])

    const { data: inventory = [], isLoading } = useInventory(200)
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()

    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {}
        catalogData.forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    // Helper para resolver taxas de qualquer marketplace
    const getMarketplaceRates = useCallback((mkt: string) => {
        if (configs.isLoading) return { comm: 0, fr: 0 }
        let comm = (configs.commission_percent || 0) / 100
        let fr = (configs.freight_percent || 0) / 100

        const upperK = mkt.toUpperCase()
        const mktKey = Object.keys(marketplaceConfigs || {}).find(k => {
            const uk = k.toUpperCase()
            if (upperK === 'ML') return uk === 'ML' || uk.includes('MERCADO')
            if (upperK === 'MAGALU') return uk === 'MAGALU' || uk.includes('MAGAZINE')
            return uk === upperK
        })
        const c = mktKey ? (marketplaceConfigs || {})[mktKey] : null

        if (mkt === 'GERAL') return { comm, fr }

        if (c?.commission !== undefined) comm = c.commission / 100
        else {
            switch (mkt) {
                case 'ML': comm = 0.16; break;
                case 'SHOPEE': comm = 0.18; break;
                case 'AMAZON': comm = 0.12; break;
                case 'MAGALU': comm = 0.15; break;
            }
        }

        if (c?.freight !== undefined) fr = c.freight / 100
        return { comm, fr }
    }, [configs, marketplaceConfigs])

    const taxRate = (configs.tax_percent || 0) / 100

    const { comm: commissionRate, fr: freightRate } = useMemo(() => getMarketplaceRates(marketplace), [marketplace, getMarketplaceRates])

    const logisticsPerUnit = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)

    // Sincroniza o preço caso o usuário esteja definindo a margem como input
    useEffect(() => {
        if (inputType === 'margin' && volume > 0 && !configs.isLoading) {
            const targetMargin = marginInput / 100

            const totalCmv = cmv * volume
            const logisticsCost = volume * logisticsPerUnit
            const totalTaxCredit = taxCredit * volume
            const otherCostsTotal = ads + otherCosts
            const fixedCosts = totalCmv + logisticsCost - totalTaxCredit + otherCostsTotal

            const rateSum = commissionRate + freightRate + taxRate
            const divisor = 1 - rateSum - targetMargin

            if (divisor > 0) {
                const newGrossRev = fixedCosts / divisor
                setPrice(newGrossRev / volume)
            } else {
                setPrice(0)
            }
        }
    }, [inputType, marginInput, volume, cmv, logisticsPerUnit, taxCredit, ads, otherCosts, commissionRate, freightRate, taxRate, configs.isLoading])

    // Sincroniza a margem input caso o usuário esteja definindo o preço como input
    useEffect(() => {
        if (inputType === 'price' && volume > 0 && price > 0 && !configs.isLoading) {
            const grossRevenue = volume * price
            const totalCmv = cmv * volume
            const commissionCost = grossRevenue * commissionRate
            const freightCost = grossRevenue * freightRate
            const logisticsCost = volume * logisticsPerUnit
            const taxCost = grossRevenue * taxRate
            const totalTaxCredit = taxCredit * volume
            const totalCosts = totalCmv + commissionCost + freightCost + logisticsCost + taxCost + ads + otherCosts

            const netProfit = grossRevenue - totalCosts + totalTaxCredit
            const mPct = (netProfit / grossRevenue) * 100
            setMarginInput(mPct)
        }
    }, [inputType, price, volume, cmv, logisticsPerUnit, taxCredit, ads, otherCosts, commissionRate, freightRate, taxRate, configs.isLoading])

    // Matemática do Simulador (Steady-state simplificado)
    const simulation = useMemo(() => {
        const grossRevenue = volume * price
        const annualRevenue = grossRevenue * 12

        // Custos e Créditos
        const totalCmv = cmv * volume
        const commissionCost = grossRevenue * commissionRate
        const freightCost = grossRevenue * freightRate
        const logisticsCost = volume * logisticsPerUnit
        const taxCost = grossRevenue * taxRate
        const adsCost = ads // Já é total
        const otherCostTotal = otherCosts // Já é total
        const totalTaxCredit = taxCredit * volume

        const totalCosts = totalCmv + commissionCost + freightCost + logisticsCost + taxCost + adsCost + otherCostTotal
        const netProfit = grossRevenue - totalCosts + totalTaxCredit

        const marginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0
        const breakEven = price > 0 ? Math.ceil((totalCosts - totalTaxCredit) / price) : 0

        // Economia Unitária (Por venda)
        const revenuePerUnit = price
        const costPerUnit = volume > 0 ? totalCosts / volume : 0
        const profitPerUnit = revenuePerUnit - costPerUnit

        return {
            volume,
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
            profitPerUnit
        }
    }, [price, volume, cmv, ads, otherCosts, commissionRate, freightRate, taxRate, logisticsPerUnit, taxCredit])

    // Helpers de formatação
    const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
    const handleMarketplaceChange = (newMkt: string) => {
        setMarketplace(newMkt as any)
    }

    const handleSave = () => {
        onSave(marginInput)
        onOpenChange(false)
    }

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[1200px] w-[95vw] p-0 overflow-hidden rounded-2xl border border-slate-200 shadow-2xl bg-white max-h-[95vh] overflow-y-auto">
                <DialogTitle className="sr-only">Simulador de Metas</DialogTitle>
                <DialogDescription className="sr-only">Simule margens da mesma forma que a viabilidade</DialogDescription>

                <div className="bg-white dark:bg-[#000000] relative overflow-hidden font-sans text-slate-900 dark:text-[#ededed] p-4 lg:p-8">
                    {/* Grid Principal Duas Colunas */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 max-w-6xl mx-auto">
                        
                        {/* Coluna da Esquerda: Formulários */}
                        <div className="lg:col-span-4">
                            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl p-6 lg:p-8 space-y-8 h-full">

                                {/* Seção 1: Produto */}
                                <div className="space-y-4">
                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Produto Base</Label>
                                        <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    aria-expanded={comboboxOpen}
                                                    disabled
                                                    className="w-full justify-between bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 text-left font-normal text-slate-700 dark:text-white/80 opacity-100 cursor-not-allowed"
                                                >
                                                    <span className="truncate">
                                                        {productName
                                                            ? productName
                                                            : isLoading ? "Carregando..." : "Selecione um produto..."}
                                                    </span>
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-white dark:bg-[#0a0a0a] border-slate-200 dark:border-white/10 shadow-md" align="start">
                                                <Command className="w-full bg-transparent">
                                                    <CommandInput
                                                        placeholder="Buscar produto..."
                                                        className="h-9 border-none focus:ring-0 text-slate-900 dark:text-white placeholder:text-slate-400 dark:text-white/40"
                                                    />
                                                    <CommandList className="max-h-[300px] overflow-y-auto">
                                                        <CommandEmpty className="py-6 text-center text-sm text-slate-400 dark:text-white/40">Nenhum produto encontrado.</CommandEmpty>
                                                        <CommandGroup>
                                                            {inventory.map((item) => (
                                                                <CommandItem
                                                                    key={item.material_id}
                                                                    value={`${item.product_name} ${item.sku || ""}`}
                                                                    onSelect={() => {
                                                                        setProductName(item.product_name || "")
                                                                        setSelectedSku(item.material_id.toString())
                                                                        setCmv(item.cost_price || 0)
                                                                        
                                                                        // Atualiza tax credit local quando muda produto
                                                                        const skuToLook = item.sku?.trim() || item.material_id.toString()
                                                                        setTaxCredit(taxCreditMap[skuToLook] || 0)
                                                                        
                                                                        setComboboxOpen(false)
                                                                    }}
                                                                    className="cursor-pointer data-[selected=true]:bg-slate-200 dark:data-[selected=true]:bg-white/10 data-[selected=true]:text-slate-900 dark:text-white aria-selected:bg-slate-200 dark:aria-selected:bg-white/10 data-[disabled]:opacity-100"
                                                                >
                                                                    <div className="flex items-center w-full">
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4 shrink-0",
                                                                                selectedSku === item.material_id.toString() ? "opacity-100 text-[#0070f3]" : "opacity-0"
                                                                            )}
                                                                        />
                                                                        <div className="flex flex-col min-w-0">
                                                                            <span className="font-medium truncate text-[13px] text-slate-800 dark:text-white/90">
                                                                                {item.product_name || `Produto ${item.material_id}`}
                                                                            </span>
                                                                            {item.sku && (
                                                                                <span className="text-[10px] text-slate-400 dark:text-white/40 font-mono uppercase tracking-tight mt-0.5">
                                                                                    SKU: {item.sku}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        <p className="text-[10px] text-slate-400 dark:text-white/40 mt-1 leading-relaxed">Selecionar um produto preenche automaticamente o CMV base.</p>
                                    </div>
                                </div>

                                <Separator className="bg-slate-200 dark:bg-white/5" />

                                {/* Seção 2: Pricing e Volume */}
                                <div className="space-y-4">
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between items-center mb-2">
                                            <Label className="text-slate-500 dark:text-white/60">
                                                {inputType === 'price' ? 'Preço de Venda' : 'Margem Alvo (%)'}
                                            </Label>
                                            <button
                                                onClick={() => setInputType(inputType === 'price' ? 'margin' : 'price')}
                                                className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-white/30 hover:text-slate-500 dark:text-white/60 transition-colors flex items-center gap-1.5"
                                            >
                                                <div className={cn("w-1.5 h-1.5 rounded-full transition-colors", inputType === 'margin' ? "bg-[#0070f3]" : "bg-slate-300 dark:bg-white/20")} />
                                                {inputType === 'price' ? 'Definir por Margem' : 'Definir por Preço'}
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">
                                                {inputType === 'price' ? 'R$' : '%'}
                                            </span>
                                            <Input
                                                type="number"
                                                value={inputType === 'price' ? price : marginInput}
                                                onChange={(e) => {
                                                    const val = Number(e.target.value)
                                                    if (inputType === 'price') setPrice(val)
                                                    else setMarginInput(val)
                                                }}
                                                className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Volume de Vendas</Label>
                                        <Input
                                            type="number"
                                            value={volume}
                                            onChange={(e) => setVolume(Number(e.target.value))}
                                            disabled
                                            className="bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 transition-colors font-mono text-slate-700 dark:text-white/60 cursor-not-allowed opacity-100"
                                        />
                                    </div>
                                </div>

                                <Separator className="bg-slate-200 dark:bg-white/5" />

                                {/* Seção 3: Custos Adicionais */}
                                <div className="space-y-4">

                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Custo do Produto (CMV)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                                            <Input
                                                type="number"
                                                value={cmv}
                                                onChange={(e) => setCmv(Number(e.target.value))}
                                                disabled
                                                className="pl-8 bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 transition-colors font-mono text-slate-700 dark:text-white/60 cursor-not-allowed opacity-100"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Crédito ICMS (Unitário)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                                            <Input
                                                type="number"
                                                value={taxCredit}
                                                onChange={(e) => setTaxCredit(Number(e.target.value))}
                                                disabled
                                                className="pl-8 bg-slate-50 dark:bg-white/[0.02] border-slate-200 dark:border-white/10 transition-colors font-mono text-[#4ade80]/60 cursor-not-allowed opacity-100"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Investimento ADS (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                                            <Input
                                                type="number"
                                                placeholder="0"
                                                value={ads || ''}
                                                onChange={(e) => setAds(Number(e.target.value))}
                                                className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-slate-500 dark:text-white/60">Outros Custos (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/40 text-sm">R$</span>
                                            <Input
                                                type="number"
                                                placeholder="0"
                                                value={otherCosts || ''}
                                                onChange={(e) => setOtherCosts(Number(e.target.value))}
                                                className="pl-8 bg-slate-100 dark:bg-[#050505] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 focus:border-slate-400 dark:focus:border-white/30 transition-colors font-mono text-slate-900 dark:text-[#ededed]"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Coluna da Direita: Painel de Resultados */}
                        <div className="lg:col-span-8">
                            <div className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-2xl p-6 lg:p-8 h-full flex flex-col">
                                <div className="flex-1 space-y-8">

                                    {/* Efeito sutil no canto do card de resultados */}
                                    <div className="absolute top-0 right-0 w-64 h-64 bg-[#0070f3]/5 rounded-full blur-[80px] pointer-events-none" />

                                    {/* 1. Métricas Principais (Grid de Cards) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

                                        {/* Destaque Maior: Lucro Mensal */}
                                        <div className="sm:col-span-1 sm:row-span-2 bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl p-4 flex flex-col hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors relative overflow-hidden group">
                                            <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#4ade80]/10 rounded-full blur-[40px] opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

                                            <div className="mb-4 relative z-10">
                                                <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Lucro Total Estimado</p>
                                                <p className={cn(
                                                    "font-mono text-[26px] font-bold tracking-tight mt-2 whitespace-nowrap",
                                                    simulation.netProfit >= 0 ? "text-[#0070f3]" : "text-[#f43f5e]"
                                                )}>
                                                    {formatCurrency(simulation.netProfit)}
                                                </p>
                                                <p className="text-slate-400 dark:text-white/40 text-[10px] uppercase tracking-widest mt-2 flex items-center gap-1.5">
                                                    Margem:
                                                    <span className={cn(
                                                        "font-bold",
                                                        simulation.marginPct >= 0 ? "text-[#4ade80]" : "text-[#f43f5e]"
                                                    )}>
                                                        {simulation.marginPct.toFixed(1)}%
                                                    </span>
                                                </p>
                                            </div>

                                            <div className="mt-auto relative z-10">
                                                <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-2">Volume Vendido</p>
                                                <p className="font-mono text-xl font-medium text-[#0070f3] tabular-nums">{simulation.volume}</p>
                                                <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Unidades</p>
                                            </div>
                                        </div>

                                        <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                                            <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Comissão e Frete</p>
                                            <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.commissionCost + simulation.freightCost)}</p>
                                            <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo Total de Venda</p>
                                        </div>

                                        <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                                            <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Custo de Produto (CMV)</p>
                                            <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.totalCmv)}</p>
                                            <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Custo da Mercadoria</p>
                                        </div>

                                        <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                                            <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Outros Custos</p>
                                            <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.otherCostTotal + simulation.adsCost)}</p>
                                            <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">ADS + Variados</p>
                                        </div>

                                        <div className="bg-slate-100 dark:bg-[#050505] border border-slate-100 dark:border-white/5 rounded-xl px-4 py-2 hover:bg-slate-200/50 dark:hover:bg-white/[0.02] transition-colors">
                                            <p className="text-slate-500 dark:text-white/60 text-[11px] font-semibold mb-1">Logística e Impostos</p>
                                            <p className="font-mono text-xl font-medium text-[#f43f5e] tabular-nums">{formatCurrency(simulation.logisticsCost + simulation.taxCost)}</p>
                                            <p className="text-slate-400 dark:text-white/30 text-[9px] uppercase tracking-widest mt-1">Impostos: {formatCurrency(simulation.taxCost)}</p>
                                        </div>
                                    </div>



                                    {/* 2. Detalhamento de Custos */}
                                    <div className="relative space-y-4 flex-1">

                                        {/* LOGO BACKGROUND WATERMARK */}
                                        {marketplace !== 'GERAL' && (
                                            <div className="absolute inset-0 flex items-center justify-center opacity-[0.05] dark:opacity-[0.15] pointer-events-none z-0 overflow-hidden mix-blend-multiply dark:mix-blend-screen">
                                                <img
                                                    src={
                                                        marketplace === 'ML' ? '/images/meli_logo_cropped.png' :
                                                            marketplace === 'SHOPEE' ? '/images/shopee_logo2_cropped.png' :
                                                                marketplace === 'AMAZON' ? '/images/amazon_logo_cropped.png' :
                                                                    '/images/magalu_logo_cropped.png'
                                                    }
                                                    alt="Watermark"
                                                    className={cn(
                                                        "w-72 h-72 object-contain",
                                                        marketplace === 'ML' ? "grayscale dark:invert" : "brightness-0 dark:invert"
                                                    )}
                                                />
                                            </div>
                                        )}

                                        <h3 className="text-sm font-semibold text-slate-700 dark:text-white/80 mb-6 relative z-10">Detalhamento de Custos</h3>

                                        <div className="space-y-4 relative z-10">
                                            {[
                                                { label: `Comissão (${(commissionRate * 100).toFixed(0)}%)`, value: simulation.commissionCost },
                                                { label: `Frete (${(freightRate * 100).toFixed(0)}%)`, value: simulation.freightCost },
                                                { label: `Impostos (${(taxRate * 100).toFixed(0)}%)`, value: simulation.taxCost },
                                                { label: 'CMV (Custo Produto)', value: simulation.totalCmv },
                                                { label: 'ADS (Investimento)', value: simulation.adsCost },
                                                { label: 'Outros Custos', value: simulation.otherCostTotal },
                                                { label: 'Crédito ICMS', value: simulation.totalTaxCredit, isCredit: true }
                                            ].map((item, idx) => {
                                                const percent = simulation.totalCosts > 0 ? (Math.abs(item.value) / simulation.totalCosts) * 100 : 0;
                                                return (
                                                    <div key={idx} className="group">
                                                        <div className="flex justify-between items-center text-xs mb-1.5">
                                                            <span className={item.isCredit ? "text-[#4ade80]" : "text-slate-500 dark:text-white/50"}>{item.label}</span>
                                                            <span className={cn("font-mono tabular-nums", item.isCredit ? "text-[#4ade80]" : "text-slate-700 dark:text-white/80")}>
                                                                {item.isCredit ? "+" : ""}{formatCurrency(item.value)}
                                                            </span>
                                                        </div>
                                                        {/* Barra de Progresso Customizada Vercel Style */}
                                                        {!item.isCredit && (
                                                            <div className="h-1 bg-slate-100 dark:bg-[#050505] rounded-full overflow-hidden border border-slate-100 dark:border-white/5">
                                                                <motion.div
                                                                    initial={{ width: 0 }}
                                                                    animate={{ width: `${percent}%` }}
                                                                    transition={{ duration: 0.5, ease: 'easeOut' }}
                                                                    className="h-full bg-[#0070f3]"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })}

                                            <div className="pt-2 flex justify-between items-center text-xs font-medium">
                                                <span className="text-slate-500 dark:text-white/60">Custos Totais</span>
                                                <span className="font-mono text-[#f43f5e] tabular-nums">{formatCurrency(simulation.totalCosts)}</span>
                                            </div>
                                        </div>
                                    </div>

                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter className="bg-slate-50 border-t border-slate-200 p-4 mt-auto">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Cancelar
                    </Button>
                    <Button onClick={handleSave} className="bg-[#0070f3] text-white hover:bg-[#0070f3]/90">
                        Salvar e Aplicar na Luneta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
