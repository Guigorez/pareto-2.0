'use client'

import { useState, useMemo, useEffect, useRef } from "react"
import {
    Calendar, Plus, Target, TrendingUp,
    Save, CheckCircle, Check, ChevronDown, History
} from "lucide-react"
import {
    Table, TableBody, TableCell, TableHead,
    TableHeader, TableRow
} from "@/components/ui/table"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import {
    Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
    useGoalByPeriod, useGoalPeriods,
    useGoalCycles, saveGoal, deleteGoal, useGoalPerformance
} from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { cn } from "@/lib/utils"
import { LunetaTable, calcMarketplaceMargins, type LunetaProduct, type LunetaPeriod } from "@/components/modules/sales/goals/LunetaTable"
import { calcMarketplacePrices } from "@/components/modules/sales/goals/goal-utils"
import { AddProductDialog } from "@/components/modules/sales/goals/AddProductDialog"
import { useProductProfileCatalog, type ProductProfileCatalogItem } from "@/hooks/use-product-profile"

interface GoalCycle {
    id: number | string
    period: string
    month_name: string
    year: number
    target_items: number
    target_revenue: number
    actual_revenue: number
    status: string
}

interface PeriodResponse {
    number: number
    start: string
    end: string
}

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function distributeVolume(total: number, count: number): number[] {
    if (count <= 0) return []
    const base = Math.floor(total / count)
    const remainder = total % count
    return Array.from({ length: count }, (_, i) =>
        i === count - 1 ? base + remainder : base
    )
}

/* ═══════════════════════════════════════════════════════
   MONTH PICKER (Light Mode)
   ═══════════════════════════════════════════════════════ */

function MonthPicker({ value, options, onChange }: {
    value: string
    options: string[]
    onChange: (v: string) => void
}) {
    const [open, setOpen] = useState(false)
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [open])

    const formatLabel = (m: string) => {
        const [y, mo] = m.split('-')
        return new Date(parseInt(y), parseInt(mo) - 1)
            .toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })
            .toUpperCase()
    }

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                className="flex items-center gap-2 border border-slate-200 dark:border-white/[0.08] px-3 py-2 rounded-lg bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors text-slate-700 dark:text-white/80 text-[13px] min-w-[160px] shadow-sm"
            >
                <Calendar className="h-4 w-4 text-blue-600 dark:text-[#0070f3] shrink-0" />
                <span className="flex-1 text-left truncate tracking-wide">{formatLabel(value)}</span>
                <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", open && "rotate-180")} />
            </button>

            {open && (
                <div className="absolute left-0 top-full z-50 mt-2 w-48 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#000] p-1.5 shadow-xl animate-in fade-in-0 zoom-in-95">
                    <div className="max-h-[280px] overflow-y-auto scrollbar-thin">
                        {options.map(m => (
                            <button
                                key={m}
                                onClick={() => { onChange(m); setOpen(false) }}
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] cursor-default transition-colors",
                                    m === value
                                        ? "bg-blue-50 dark:bg-white/[0.04] text-blue-700 dark:text-[#ededed] font-medium"
                                        : "text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-[#ededed] hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                                )}
                            >
                                <Check className={cn("h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-[#0070f3]", m === value ? "opacity-100" : "opacity-0")} />
                                {formatLabel(m)}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}



/* ═══════════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════════ */

export default function GoalsPage() {
    const queryClient = useQueryClient()

    const [selectedPeriod, setSelectedPeriod] = useState(() => {
        const now = new Date()
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    })

    const [products, setProducts] = useState<LunetaProduct[]>([])
    const [hasChanges, setHasChanges] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [addDialogOpen, setAddDialogOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [initialized, setInitialized] = useState(false)

    // Data fetching
    const { data: periodsData, isLoading: periodsLoading } = useGoalPeriods(selectedPeriod)
    const { data: savedGoal, isLoading: goalLoading } = useGoalByPeriod(selectedPeriod)
    const { data: performanceData } = useGoalPerformance(selectedPeriod)
    const { data: inventoryData, isLoading: inventoryLoading } = useInventory(500)
    const inventory = useMemo(() => inventoryData || [], [inventoryData])
    const { data: cycles = [] } = useGoalCycles()
    const financialConfigs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    
    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {};
        (catalogData as ProductProfileCatalogItem[]).forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    const periods: LunetaPeriod[] = useMemo(() => {
        if (!periodsData?.periods) return []
        return (periodsData.periods as PeriodResponse[]).map((p) => ({
            number: p.number,
            label: `${p.start.slice(8, 10)}/${p.start.slice(5, 7)} - ${p.end.slice(8, 10)}/${p.end.slice(5, 7)}`,
            start: p.start,
            end: p.end
        }))
    }, [periodsData])

    const currentPeriodNumber = periodsData?.current_period || 0

    const monthOptions = useMemo(() => {
        const opts: string[] = []
        const now = new Date()
        for (let i = -3; i < 6; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
            opts.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
        }
        (cycles as GoalCycle[]).forEach((c) => {
            if (!opts.includes(c.period)) opts.unshift(c.period)
        })
        return [...new Set(opts)].sort()
    }, [cycles])

    const [calculationMode, setCalculationMode] = useState<'margin' | 'price'>('margin')
    const initializationRef = useRef<string | null>(null)

    useEffect(() => {
        if (goalLoading || periodsLoading || inventoryLoading) return
        
        const goalId = savedGoal?.goal?.id || 'none'
        const initKey = `${selectedPeriod}-${goalId}`

        if (initializationRef.current === initKey) return
        if (savedGoal?.products && savedGoal.products.length > 0) {
            interface SavedGoalProduct {
                material_id?: string | number
                product_code?: string
                product_name: string
                cost?: number
                target_volume: number
                weekly_config?: Array<{
                    price: number
                    target_margin?: number
                    spend_margin?: number
                }>
            }
            const loaded: LunetaProduct[] = savedGoal.products.map((p: SavedGoalProduct) => {
                const inv = inventory.find((i) =>
                    (p.product_code && i.sku?.trim() === p.product_code?.trim() && i.sku !== "N/A") ||
                    i.product_name === p.product_name ||
                    i.material_id?.toString() === p.material_id?.toString()
                )
                const weeklyConfig = p.weekly_config || []
                const cost = inv?.cost_price || p.cost || 0
                const taxCredit = taxCreditMap[(p.product_code || "").trim()] || 0

                return {
                    materialId: inv?.material_id?.toString() || '',
                    name: p.product_name,
                    sku: (p.product_code || '').trim(),
                    stock: inv?.quantity || 0,
                    cost,
                    taxCredit,
                    targetVolume: p.target_volume,
                    weeklyTargetMargins: periods.length > 0
                        ? periods.map((_, i) => {
                            const w = weeklyConfig[i]
                            if (w?.target_margin !== undefined && w?.target_margin !== null) {
                                return w.target_margin
                            }
                            if (w && w.price > 0 && cost > 0 && !financialConfigs.isLoading) {
                                const margins = calcMarketplaceMargins(w.price, cost, taxCredit, financialConfigs, marketplaceConfigs || {})
                                const siteMargin = margins.find(m => m.id === 'mgl')?.marginPct ?? 20
                                return Number(siteMargin.toFixed(1))
                            }
                            return 20
                        })
                        : weeklyConfig.map((w) => w?.target_margin ?? 20),
                    weeklySpendMargins: periods.length > 0
                        ? periods.map((_, i) => weeklyConfig[i]?.spend_margin || 0)
                        : weeklyConfig.map((w) => w?.spend_margin || 0),
                    weeklyTargetPrices: periods.length > 0
                        ? periods.map((_, i) => weeklyConfig[i]?.price || 0)
                        : weeklyConfig.map((w) => w?.price || 0)
                }
            })
            setProducts(loaded)
        } else {
            setProducts([])
        }
        setHasChanges(false)
        setInitialized(true)
        initializationRef.current = initKey
    }, [savedGoal, inventory, periods, goalLoading, periodsLoading, inventoryLoading, selectedPeriod, financialConfigs, marketplaceConfigs, taxCreditMap])

    useEffect(() => {
        if (Object.keys(taxCreditMap).length === 0) return
        setProducts(prev => prev.map(p => ({
            ...p,
            taxCredit: taxCreditMap[p.sku?.trim()] || 0
        })))
    }, [taxCreditMap])

    const handleVolumeChange = (idx: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            next[idx] = { ...next[idx], targetVolume: Math.max(0, value) }
            return next
        })
        setHasChanges(true)
    }

    const handleMarginChange = (pIdx: number, wIdx: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            const margins = [...(next[pIdx].weeklyTargetMargins || [])]
            margins[wIdx] = value
            next[pIdx] = { ...next[pIdx], weeklyTargetMargins: margins }
            return next
        })
        setHasChanges(true)
    }

    const handleSpendMarginChange = (pIdx: number, wIdx: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            const spendMargins = [...(next[pIdx].weeklySpendMargins || [])]
            spendMargins[wIdx] = value
            next[pIdx] = { ...next[pIdx], weeklySpendMargins: spendMargins }
            return next
        })
        setHasChanges(true)
    }

    const handleTargetPriceChange = (pIdx: number, wIdx: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            const prices = [...(next[pIdx].weeklyTargetPrices || [])]
            prices[wIdx] = Math.max(0, value)
            next[pIdx] = { ...next[pIdx], weeklyTargetPrices: prices }
            return next
        })
        setHasChanges(true)
    }

    const handleRemoveProduct = (idx: number) => {
        setProducts(prev => prev.filter((_, i) => i !== idx))
        setHasChanges(true)
    }

    interface CatalogItem {
        materialId?: string | number
        material_id?: string | number
        name?: string
        product_name?: string
        sku?: string
        stock?: number
        quantity?: number
        cost?: number
        cost_price?: number
    }

    const handleAddProduct = (item: CatalogItem, targetVolume: number) => {
        setProducts(prev => [...prev, {
            materialId: item.materialId?.toString() || item.material_id?.toString() || "",
            name: item.name || item.product_name || "Sem Nome",
            sku: item.sku || "N/A",
            stock: item.stock || item.quantity || 0,
            cost: item.cost || item.cost_price || 0,
            taxCredit: taxCreditMap[(item.sku || "").trim()] || 0,
            targetVolume,
            weeklyTargetMargins: periods.map(() => 20), // default target margin is 20%
            weeklySpendMargins: periods.map(() => 0),
            weeklyTargetPrices: periods.map(() => 0)
        }])
        setHasChanges(true)
        setAddDialogOpen(false)
    }

    const handleSave = async (status: string = "draft") => {
        setIsSaving(true)
        try {
            const payload = products.map(p => {
                const vols = distributeVolume(p.targetVolume, periods.length)
                return {
                    material_id: parseInt(p.materialId),
                    product_code: p.sku,
                    product_name: p.name,
                    target_volume: p.targetVolume,
                    weekly_config: periods.map((period, i) => {
                        const targetMargin = p.weeklyTargetMargins[i] || 0
                        const spendMargin = p.weeklySpendMargins[i] || 0
                        
                        let savedPrice = p.weeklyTargetPrices[i] || 0
                        let savedMargin = targetMargin

                        if (calculationMode === 'margin') {
                            const calculatedPrices = calcMarketplacePrices(targetMargin, p.cost, p.taxCredit, financialConfigs, marketplaceConfigs || {})
                            const sitePrice = calculatedPrices.find(cp => cp.id === 'mgl')?.price || 0
                            savedPrice = Number(sitePrice.toFixed(2))
                        } else {
                            if (savedPrice > 0 && p.cost > 0) {
                                const margins = calcMarketplaceMargins(savedPrice, p.cost, p.taxCredit, financialConfigs, marketplaceConfigs || {})
                                const siteMargin = margins.find(cp => cp.id === 'mgl')?.marginPct || 0
                                savedMargin = Number(siteMargin.toFixed(2))
                            }
                        }
                        
                        return {
                            period: period.number,
                            volume: vols[i],
                            price: savedPrice,
                            target_margin: savedMargin,
                            spend_margin: spendMargin
                        }
                    })
                }
            })
            await saveGoal(selectedPeriod, payload, status)
            await queryClient.invalidateQueries({ queryKey: ['goal'] })
            await queryClient.invalidateQueries({ queryKey: ['goal-cycles'] })
            await queryClient.invalidateQueries({ queryKey: ['goal-progress'] })
            setHasChanges(false)
        } catch (error) {
            console.error("Failed to save:", error)
            alert("Erro ao salvar meta. Tente novamente.")
        } finally {
            setIsSaving(false)
        }
    }

    const handleDelete = async () => {
        try {
            await deleteGoal(selectedPeriod)
            await queryClient.invalidateQueries({ queryKey: ['goal'] })
            await queryClient.invalidateQueries({ queryKey: ['goal-cycles'] })
            setProducts([])
            setHasChanges(false)
            setDeleteDialogOpen(false)
        } catch (error) {
            console.error("Failed to delete:", error)
        }
    }

    const isLoading = goalLoading || periodsLoading || !initialized
    const hasGoal = products.length > 0
    const goalStatus = savedGoal?.status || "none"

    return (
        <div className="w-full min-h-[calc(100vh-64px)] bg-white dark:bg-[#000000] transition-colors relative overflow-hidden">
            {/* Efeito de luz ambiente espelhado do Sandbox */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-white/[0.03] rounded-full blur-[120px] pointer-events-none" />
            
            <div className="max-w-[1200px] mx-auto py-8 px-4 sm:px-6 md:px-8 space-y-6 animate-in fade-in duration-700 relative z-10">
            
            {/* ── Header ── */}
            <header className="flex flex-col lg:flex-row justify-between lg:items-end gap-6 mb-8">
                <div>
                    <div className="flex items-center gap-3 mb-3">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900 dark:text-[#ededed] tracking-tight">Metas de Vendas</h1>
                            {goalStatus !== "none" && (
                                <span className={cn(
                                    "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider mt-1 inline-block",
                                    goalStatus === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                                )}>
                                    {goalStatus === "active" ? "Ativa" : "Rascunho"}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-3 mt-4">
                        <MonthPicker
                            value={selectedPeriod}
                            options={monthOptions}
                            onChange={setSelectedPeriod}
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 md:gap-3">
                    {/* Histórico Dialog */}
                    {(cycles as GoalCycle[]).length > 0 && (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="flex items-center gap-2 border border-slate-200 dark:border-white/[0.08] px-3 py-2 rounded-lg bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors text-slate-700 dark:text-white/70 hover:text-slate-900 dark:hover:text-white text-[13px] shadow-sm">
                                    <History className="w-4 h-4 text-slate-500 dark:text-white/50" /> Histórico
                                </button>
                            </DialogTrigger>
                            <DialogContent className="w-full max-w-xl max-h-[80vh] overflow-y-auto bg-white dark:bg-[#0a0a0a] border-slate-200 dark:border-white/[0.08]">
                                <DialogHeader className="mb-4">
                                    <DialogTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed]">
                                        <TrendingUp className="h-5 w-5 text-blue-600 dark:text-[#0070f3]" />
                                        Histórico de Metas
                                    </DialogTitle>
                                    <DialogDescription className="text-slate-500 dark:text-white/50">
                                        Visualize todos os meses configurados.
                                    </DialogDescription>
                                </DialogHeader>
                                <Table>
                                    <TableHeader>
                                        <TableRow className="border-b border-slate-200 dark:border-white/[0.04] hover:bg-transparent dark:hover:bg-transparent">
                                            <TableHead className="text-slate-500 dark:text-white/40">Período</TableHead>
                                            <TableHead className="text-right text-slate-500 dark:text-white/40">Vol</TableHead>
                                            <TableHead className="text-right text-slate-500 dark:text-white/40">Meta R$</TableHead>
                                            <TableHead className="text-right text-slate-500 dark:text-white/40">Real R$</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {(cycles as GoalCycle[]).map((cycle) => (
                                            <TableRow
                                                key={cycle.id}
                                                className={cn(
                                                    "cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.02] border-b border-slate-100 dark:border-white/[0.02]",
                                                    cycle.period === selectedPeriod ? "bg-blue-50/50 dark:bg-white/[0.04]" : ""
                                                )}
                                                onClick={() => setSelectedPeriod(cycle.period)}
                                            >
                                                <TableCell className="font-semibold whitespace-nowrap text-slate-900 dark:text-[#ededed]">
                                                    {cycle.month_name} {cycle.year}
                                                </TableCell>
                                                <TableCell className="text-right font-medium text-slate-600 dark:text-white/70">{cycle.target_items}</TableCell>
                                                <TableCell className="text-right font-medium text-slate-500 dark:text-white/50">
                                                    {fmt.format(cycle.target_revenue)}
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-emerald-600 dark:text-[#4ade80]">
                                                    {fmt.format(cycle.actual_revenue || 0)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </DialogContent>
                        </Dialog>
                    )}

                    <button 
                        onClick={() => setAddDialogOpen(true)} 
                        disabled={isLoading || periods.length === 0}
                        className="flex items-center gap-2 border border-slate-200 dark:border-white/[0.08] px-3 py-2 rounded-lg bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors text-slate-700 dark:text-white/70 hover:text-slate-900 dark:hover:text-white text-[13px] shadow-sm disabled:opacity-50"
                    >
                        <Plus className="w-4 h-4 text-slate-500 dark:text-white/50" /> Produto
                    </button>

                    {hasGoal && (
                        <>
                            <button 
                                onClick={() => handleSave("draft")} 
                                disabled={!hasChanges || isSaving}
                                className="flex items-center gap-2 border border-slate-200 dark:border-white/[0.08] px-3 py-2 rounded-lg bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors text-slate-700 dark:text-white/70 hover:text-slate-900 dark:hover:text-white text-[13px] shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Save className="w-4 h-4 text-slate-500 dark:text-white/50" /> {isSaving ? "Salvando..." : "Salvar"}
                            </button>
                            <button 
                                onClick={() => handleSave("active")} 
                                disabled={isSaving || products.length === 0}
                                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 dark:bg-[#ededed] text-white dark:text-black font-medium hover:bg-emerald-700 dark:hover:bg-white transition-colors text-[13px] shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <CheckCircle className="w-4 h-4" /> Confirmar
                            </button>
                        </>
                    )}
                </div>
            </header>

            {/* ── Loading ── */}
            {isLoading && (
                <div className="flex items-center justify-center h-48 border border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border-dashed">
                    <div className="text-center space-y-3 text-slate-500 dark:text-white/50">
                        <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 dark:border-[#0070f3] animate-spin mx-auto" />
                        <p className="text-sm font-medium">Carregando dados...</p>
                    </div>
                </div>
            )}

            {/* ── Content ── */}
            {!isLoading && (
                <>
                    {!hasGoal && (
                        <div className="text-center py-24 border-2 border-slate-200 dark:border-white/10 border-dashed rounded-2xl bg-slate-50 dark:bg-[#0a0a0a] transition-colors">
                            <Target className="w-10 h-10 text-slate-400 dark:text-white/20 mx-auto mb-4" />
                            <h3 className="text-slate-900 dark:text-[#ededed] font-bold mb-2">Nenhuma meta definida</h3>
                            <p className="text-slate-500 dark:text-white/50 text-sm mb-6 max-w-sm mx-auto">Comece adicionando produtos para projetar seu volume e preço ao longo das semanas.</p>
                            <button 
                                onClick={() => setAddDialogOpen(true)}
                                disabled={periods.length === 0}
                                className="px-4 py-2 bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] shadow-sm rounded-lg text-sm text-slate-700 dark:text-white/70 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors disabled:opacity-50 font-medium"
                            >
                                <Plus className="w-4 h-4 inline-block mr-2" /> Adicionar Produto
                            </button>
                        </div>
                    )}

                    {hasGoal && (
                        <LunetaTable 
                            products={products}
                            periods={periods}
                            currentPeriodNumber={currentPeriodNumber}
                            onVolumeChange={handleVolumeChange}
                            onMarginChange={handleMarginChange}
                            onSpendMarginChange={handleSpendMarginChange}
                            onTargetPriceChange={handleTargetPriceChange}
                            onRemoveProduct={handleRemoveProduct}
                            performanceData={performanceData as any}
                            calculationMode={calculationMode}
                            onCalculationModeChange={setCalculationMode}
                        />
                    )}
                </>
            )}

            {/* ── Dialogs ── */}
            <AddProductDialog
                open={addDialogOpen}
                onOpenChange={setAddDialogOpen}
                inventory={inventory}
                existingIds={products.map(p => p.materialId)}
                onAdd={handleAddProduct}
            />

            <ParetoDelete
                open={deleteDialogOpen}
                onOpenChange={setDeleteDialogOpen}
                onConfirm={handleDelete}
                severity="medium"
                title="Excluir Meta"
                itemName="toda a meta deste mês"
                description="Tem certeza que deseja excluir toda a meta deste mês? Esta ação não pode ser desfeita."
            />
        </div>
        </div>
    )
}
