'use client'

import { useState, useMemo, useEffect, useRef } from "react"
import {
    Calendar, Plus, Target, TrendingUp,
    Save, CheckCircle, ChevronDown, History, Tag, Download, Sparkles, Layers,
    ArrowUpRight, ArrowDownRight
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
    Table, TableBody, TableCell, TableHead,
    TableHeader, TableRow
} from "@/components/ui/table"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import {
    Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
    useGoalByPeriod, useGoalPeriods,
    useGoalCycles, saveGoal, deleteGoal, useGoalPerformance
} from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { cn } from "@/lib/utils"
import { LunetaTable, CreateTagDialog, calcMarketplaceMargins, type LunetaProduct, type LunetaPeriod, suggestSpendMargin, getProductStrategy } from "@/components/modules/sales/goals/LunetaTable"
import { LunetaPerformanceChart } from "@/components/modules/sales/goals/LunetaPerformanceChart"
import { LunetaSidePanel } from "@/components/modules/sales/goals/LunetaSidePanel"
import { calcMarketplacePrices } from "@/components/modules/sales/goals/goal-utils"
import { AddProductDialog } from "@/components/modules/sales/goals/AddProductDialog"
import { ImportSOPDialog } from "@/components/modules/sales/goals/ImportSOPDialog"
import { useProductProfileCatalog, useUpsertProductProfile, type ProductProfileCatalogItem } from "@/hooks/use-product-profile"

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
   MONTH PICKER (Modernized Popover)
   ═══════════════════════════════════════════════════════ */

function MonthPicker({ value, options, onChange }: {
    value: string
    options: string[]
    onChange: (v: string) => void
}) {
    const [open, setOpen] = useState(false)

    const formatLabel = (m: string) => {
        const [y, mo] = m.split('-')
        const formatted = new Date(parseInt(y), parseInt(mo) - 1)
            .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
        return formatted.charAt(0).toUpperCase() + formatted.slice(1)
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 sm:h-8 w-full sm:w-auto gap-2 px-3 text-xs font-medium bg-card border border-border hover:bg-muted/40 shadow-2xs text-foreground rounded-lg cursor-pointer min-w-[155px] justify-between"
                >
                    <div className="flex items-center gap-1.5 truncate">
                        <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{formatLabel(value)}</span>
                    </div>
                    <ChevronDown className={cn("w-3.5 h-3.5 opacity-60 transition-transform shrink-0 ml-0.5", open && "rotate-180")} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1.5 bg-card border border-border rounded-lg shadow-xl">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Selecione o Mês
                </div>
                <div className="max-h-56 overflow-y-auto space-y-0.5 mt-1">
                    {options.map(m => {
                        const isSelected = m === value
                        return (
                            <button
                                key={m}
                                onClick={() => {
                                    onChange(m)
                                    setOpen(false)
                                }}
                                className={cn(
                                    "flex w-full items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer text-left",
                                    isSelected
                                        ? "bg-muted text-foreground font-semibold"
                                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                )}
                            >
                                <span>{formatLabel(m)}</span>
                            </button>
                        )
                    })}
                </div>
            </PopoverContent>
        </Popover>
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
    const [selectedSku, setSelectedSku] = useState<string | null>(null)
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
    const { mutate: upsertProfile } = useUpsertProductProfile()
    const inventory = useMemo(() => inventoryData || [], [inventoryData])
    const { data: cycles = [] } = useGoalCycles()
    const financialConfigs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    
    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {};
        (catalogData as any[]).forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])
    
    const leadTimeMap = useMemo(() => {
        const m: Record<string, number> = {};
        (catalogData as any[]).forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.supplier_lead_time || 45
        })
        return m
    }, [catalogData])
    
    const tagsMap = useMemo(() => {
        const m: Record<string, string[]> = {};
        (catalogData as any[]).forEach((item) => {
            if (item.product_sku) {
                try {
                    m[item.product_sku.trim()] = JSON.parse(item.tags || "[]")
                } catch {
                    m[item.product_sku.trim()] = []
                }
            }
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
                const sku = (p.product_code || '').trim()
                const cost = inv?.cost_price || p.cost || 0
                const taxCredit = taxCreditMap[sku] || 0
                const tags = tagsMap[sku] || []
                const stock = inv?.quantity || 0
                const salesPeriod = inv?.sales_period || 0
                const leadTime = leadTimeMap[sku] || 45
                const coverageDays = salesPeriod > 0 ? Math.round(stock / (salesPeriod / 30)) : 999
                const strategy = getProductStrategy(tags)

                return {
                    materialId: inv?.material_id?.toString() || '',
                    name: p.product_name,
                    sku,
                    stock,
                    cost,
                    taxCredit,
                    targetVolume: p.target_volume,
                    tags,
                    salesPeriod,
                    leadTime,
                    coverageDays,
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
                        ? periods.map((_, i) => {
                            const val = weeklyConfig[i]?.spend_margin;
                            if (val !== undefined && val !== null && val > 0) return val;
                            return suggestSpendMargin(strategy, coverageDays, leadTime);
                        })
                        : weeklyConfig.map((w) => {
                            const val = w?.spend_margin;
                            if (val !== undefined && val !== null && val > 0) return val;
                            return suggestSpendMargin(strategy, coverageDays, leadTime);
                        }),
                    isSuggestedSpendMargin: periods.length > 0
                        ? periods.map((_, i) => {
                            const val = weeklyConfig[i]?.spend_margin;
                            return !(val !== undefined && val !== null && val > 0);
                        })
                        : weeklyConfig.map((w) => {
                            const val = w?.spend_margin;
                            return !(val !== undefined && val !== null && val > 0);
                        }),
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

    const handleTagUpdate = (sku: string, newTags: string[]) => {
        setProducts(prev => prev.map(p => {
            if (p.sku === sku) {
                return { ...p, tags: newTags }
            }
            return p
        }))

        // auto-save to backend
        upsertProfile({
            productSku: sku,
            payload: {
                tags: JSON.stringify(newTags)
            }
        })
    }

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
            
            const isSuggested = [...(next[pIdx].isSuggestedSpendMargin || [])]
            isSuggested[wIdx] = false
            
            next[pIdx] = { ...next[pIdx], weeklySpendMargins: spendMargins, isSuggestedSpendMargin: isSuggested }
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

    const handleImportSOP = (matrixRows: any[]) => {
        if (!matrixRows || matrixRows.length === 0) return

        const newProducts = [...products]
        const [year, month] = selectedPeriod.split('-').map(Number)

        matrixRows.forEach(row => {
            const monthData = row.months?.find((m: any) => m.year === year && m.month === month)
            const targetVolume = monthData?.target_qty || 0
            if (targetVolume <= 0) return // Skip products with 0 target

            const existingIndex = newProducts.findIndex(p => p.sku === row.product_sku)
            if (existingIndex >= 0) {
                // Update existing
                newProducts[existingIndex] = {
                    ...newProducts[existingIndex],
                    targetVolume
                }
            } else {
                // Add new
                const sku = (row.product_sku || "").trim()
                const tags = tagsMap[sku] || []
                const inv = inventory.find(i => i.sku?.trim() === sku)
                const stock = inv?.quantity || 0
                const salesPeriod = inv?.sales_period || 0
                const leadTime = leadTimeMap[sku] || 45
                const coverageDays = salesPeriod > 0 ? Math.round(stock / (salesPeriod / 30)) : 999
                const strategy = getProductStrategy(tags)

                newProducts.push({
                    materialId: row.material_id?.toString() || "",
                    name: row.product_name || "Sem Nome",
                    sku,
                    stock,
                    cost: row.unit_cost || inv?.cost_price || 0,
                    taxCredit: taxCreditMap[sku] || 0,
                    targetVolume,
                    tags,
                    salesPeriod,
                    leadTime,
                    coverageDays,
                    weeklyTargetMargins: periods.map(() => 20),
                    weeklySpendMargins: periods.map(() => suggestSpendMargin(strategy, coverageDays, leadTime)),
                    isSuggestedSpendMargin: periods.map(() => true),
                    weeklyTargetPrices: periods.map(() => 0)
                })
            }
        })
        setProducts(newProducts)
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
        const sku = (item.sku || "").trim()
        const tags = tagsMap[sku] || []
        const inv = inventory.find(i => i.sku?.trim() === sku)
        const stock = item.stock || item.quantity || 0
        const salesPeriod = inv?.sales_period || 0
        const leadTime = leadTimeMap[sku] || 45
        const coverageDays = salesPeriod > 0 ? Math.round(stock / (salesPeriod / 30)) : 999
        const strategy = getProductStrategy(tags)
        
        setProducts(prev => [...prev, {
            materialId: item.materialId?.toString() || item.material_id?.toString() || "",
            name: item.name || item.product_name || "Sem Nome",
            sku,
            stock,
            cost: item.cost || item.cost_price || 0,
            taxCredit: taxCreditMap[sku] || 0,
            targetVolume,
            tags,
            salesPeriod,
            leadTime,
            coverageDays,
            weeklyTargetMargins: periods.map(() => 20), // default target margin is 20%
            weeklySpendMargins: periods.map(() => suggestSpendMargin(strategy, coverageDays, leadTime)),
            isSuggestedSpendMargin: periods.map(() => true),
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

    const summaryKpis = useMemo(() => {
        let totalTargetVolume = 0
        let totalRealVolume = 0
        let totalProjectedRevenue = 0
        let totalActualRevenue = 0
        let totalWeightedMargin = 0

        products.forEach(p => {
            totalTargetVolume += p.targetVolume || 0
            const perf = (performanceData as any)?.products?.find((pr: any) => pr.product_code?.trim() === p.sku?.trim())
            const realVol = perf?.periods?.reduce((sum: number, period: any) => sum + (period.real_vol || 0), 0) || 0
            totalRealVolume += realVol

            const avgMargin = p.weeklyTargetMargins?.length 
                ? p.weeklyTargetMargins.reduce((sum, m) => sum + m, 0) / p.weeklyTargetMargins.length 
                : 0
            totalWeightedMargin += (avgMargin * (p.targetVolume || 0))

            const avgPrice = p.weeklyTargetPrices?.length 
                ? p.weeklyTargetPrices.reduce((sum, pr) => sum + pr, 0) / p.weeklyTargetPrices.length
                : (p.cost ? p.cost * 1.5 : 0)
            totalProjectedRevenue += (avgPrice * (p.targetVolume || 0))
        })

        const goalCycle = (cycles as GoalCycle[]).find(c => c.period === selectedPeriod)
        if (goalCycle) {
            if (goalCycle.target_revenue > 0) totalProjectedRevenue = goalCycle.target_revenue
            if (goalCycle.actual_revenue > 0) totalActualRevenue = goalCycle.actual_revenue
        }

        const avgMarginPct = totalTargetVolume > 0 ? totalWeightedMargin / totalTargetVolume : 0
        const volumeProgressPct = totalTargetVolume > 0 ? (totalRealVolume / totalTargetVolume) * 100 : 0

        return {
            totalProducts: products.length,
            totalTargetVolume,
            totalRealVolume,
            volumeProgressPct,
            totalProjectedRevenue,
            totalActualRevenue,
            avgMarginPct,
        }
    }, [products, performanceData, cycles, selectedPeriod])

    const isLoading = goalLoading || periodsLoading || !initialized
    const hasGoal = products.length > 0

    return (
        <div className="relative overflow-hidden transition-colors">
            <div id="luneta-content" className="relative z-10 text-foreground animate-in fade-in duration-700 bg-transparent rounded-xl min-w-0 w-full mx-auto">
                {/* 1. Header & Actions Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 flex-wrap mb-5 sm:mb-6">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-foreground font-display">
                            Metas de Vendas
                        </h1>
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                        <MonthPicker
                            value={selectedPeriod}
                            options={monthOptions}
                            onChange={setSelectedPeriod}
                        />

                        {/* History Dialog */}
                        {(cycles as GoalCycle[]).length > 0 && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="min-h-11 sm:h-8 w-full sm:w-auto gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                                    >
                                        <History className="w-3.5 h-3.5 text-primary" />
                                        Histórico
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="w-full max-w-xl max-h-[85vh] overflow-y-auto bg-card border border-border rounded-xl shadow-xl">
                                    <DialogHeader>
                                        <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                                            <TrendingUp className="h-4 w-4 text-primary" />
                                            Histórico de Metas
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-muted-foreground">
                                            Visualize e acesse todos os ciclos de metas configurados.
                                        </DialogDescription>
                                    </DialogHeader>

                                    <div className="rounded-lg border border-border overflow-hidden">
                                        <Table>
                                            <TableHeader className="bg-muted/40">
                                                <TableRow className="border-b border-border hover:bg-transparent">
                                                    <TableHead className="text-xs font-semibold text-muted-foreground">Período</TableHead>
                                                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">Vol</TableHead>
                                                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">Meta R$</TableHead>
                                                    <TableHead className="text-right text-xs font-semibold text-muted-foreground">Real R$</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {(cycles as GoalCycle[]).map((cycle) => (
                                                    <TableRow
                                                        key={cycle.id}
                                                        className={cn(
                                                            "cursor-pointer transition-colors hover:bg-muted/40 border-b border-border/50 last:border-0",
                                                            cycle.period === selectedPeriod ? "bg-muted/60" : ""
                                                        )}
                                                        onClick={() => setSelectedPeriod(cycle.period)}
                                                    >
                                                        <TableCell className="font-semibold text-xs whitespace-nowrap text-foreground">
                                                            {cycle.month_name} {cycle.year}
                                                        </TableCell>
                                                        <TableCell className="text-right text-xs font-mono font-medium text-muted-foreground">
                                                            {cycle.target_items}
                                                        </TableCell>
                                                        <TableCell className="text-right text-xs font-mono font-medium text-muted-foreground">
                                                            {fmt.format(cycle.target_revenue)}
                                                        </TableCell>
                                                        <TableCell className="text-right text-xs font-mono font-bold text-emerald-600">
                                                            {fmt.format(cycle.actual_revenue || 0)}
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>

                                    <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
                                        <DialogClose asChild>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-3 text-xs font-medium rounded-lg border-border hover:bg-muted/50 cursor-pointer"
                                            >
                                                Fechar
                                            </Button>
                                        </DialogClose>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        )}

                        <ImportSOPDialog 
                            selectedPeriod={selectedPeriod} 
                            onImport={handleImportSOP}
                            trigger={
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="min-h-11 sm:h-8 w-full sm:w-auto gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 text-primary" />
                                    Puxar do S&OP
                                </Button>
                            }
                        />

                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAddDialogOpen(true)}
                            disabled={isLoading || periods.length === 0}
                            className="min-h-11 sm:h-8 w-full sm:w-auto gap-1.5 px-3 text-xs font-medium bg-card border border-border hover:bg-muted/40 shadow-2xs text-foreground rounded-lg cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5 text-primary" />
                            Adicionar Produto
                        </Button>

                        {hasGoal && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleSave("active")}
                                disabled={!hasChanges || isSaving || products.length === 0}
                                className={cn(
                                    "min-h-11 sm:h-8 w-full sm:w-auto gap-1.5 px-3.5 text-xs font-medium bg-card border border-border shadow-2xs rounded-lg cursor-pointer transition-all",
                                    hasChanges
                                        ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 shadow-xs"
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted/40 disabled:opacity-50"
                                )}
                            >
                                <Save className="w-3.5 h-3.5 text-primary" />
                                {isSaving ? "Salvando..." : hasChanges ? "Salvar Alterações" : "Meta Salva"}
                            </Button>
                        )}
                    </div>
                </div>

                {/* 2. Standardized 4-Card Hero Row */}
                {hasGoal && (
                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5 w-full items-stretch mb-5 sm:mb-6">
                        {/* Card 1: Faturamento Projetado */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-center justify-between gap-1 shrink-0">
                                <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Faturamento Projetado</span>
                                {summaryKpis.totalProjectedRevenue > 0 && summaryKpis.totalActualRevenue > 0 && (
                                    <span className={cn(
                                        "inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border",
                                        (summaryKpis.totalActualRevenue / summaryKpis.totalProjectedRevenue) >= 1
                                            ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/60 dark:border-emerald-800/40"
                                            : (summaryKpis.totalActualRevenue / summaryKpis.totalProjectedRevenue) >= 0.5
                                            ? "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200/60 dark:border-amber-800/40"
                                            : "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200/60 dark:border-rose-800/40"
                                    )}>
                                        {(summaryKpis.totalActualRevenue / summaryKpis.totalProjectedRevenue) >= 0.5 ? (
                                            <ArrowUpRight className="w-3 h-3" />
                                        ) : (
                                            <ArrowDownRight className="w-3 h-3" />
                                        )}
                                        {((summaryKpis.totalActualRevenue / summaryKpis.totalProjectedRevenue) * 100).toFixed(0)}%
                                    </span>
                                )}
                            </div>
                            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                                    {fmt.format(summaryKpis.totalProjectedRevenue)}
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Real: {fmt.format(summaryKpis.totalActualRevenue)}
                                </p>
                            </div>
                        </div>

                        {/* Card 2: Volume de Vendas */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-center justify-between gap-1 shrink-0">
                                <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Volume de Vendas</span>
                                {summaryKpis.volumeProgressPct >= 100 ? (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40">
                                        <ArrowUpRight className="w-3 h-3" />
                                        {summaryKpis.volumeProgressPct.toFixed(0)}%
                                    </span>
                                ) : summaryKpis.volumeProgressPct >= 50 ? (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded-md border border-amber-200/60 dark:border-amber-800/40">
                                        <ArrowUpRight className="w-3 h-3" />
                                        {summaryKpis.volumeProgressPct.toFixed(0)}%
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-800/40">
                                        <ArrowDownRight className="w-3 h-3" />
                                        {summaryKpis.volumeProgressPct.toFixed(0)}%
                                    </span>
                                )}
                            </div>
                            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                                    {summaryKpis.totalRealVolume.toLocaleString("pt-BR")}{" "}
                                    <span className="text-xs font-normal text-muted-foreground font-sans">
                                        / {summaryKpis.totalTargetVolume.toLocaleString("pt-BR")} un
                                    </span>
                                </div>
                                <div className="w-full bg-muted/40 h-1.5 rounded-full overflow-hidden mt-3">
                                    <div
                                        className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                                        style={{ width: `${Math.min(summaryKpis.volumeProgressPct, 100)}%` }}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Card 3: Margem Média Alvo */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-center justify-between gap-1 shrink-0">
                                <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Margem Média Alvo</span>
                                {summaryKpis.avgMarginPct > 0 && (
                                    <span className={cn(
                                        "inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border",
                                        summaryKpis.avgMarginPct >= 20
                                            ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/60 dark:border-emerald-800/40"
                                            : summaryKpis.avgMarginPct >= 10
                                            ? "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200/60 dark:border-amber-800/40"
                                            : "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200/60 dark:border-rose-800/40"
                                    )}>
                                        {summaryKpis.avgMarginPct >= 10 ? (
                                            <ArrowUpRight className="w-3 h-3" />
                                        ) : (
                                            <ArrowDownRight className="w-3 h-3" />
                                        )}
                                        +{summaryKpis.avgMarginPct.toFixed(1).replace(".", ",")}%
                                    </span>
                                )}
                            </div>
                            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                                    {summaryKpis.avgMarginPct.toFixed(1).replace(".", ",")}%
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Modo: {calculationMode === "price" ? "Preço Fixo (R$)" : "Margem Alvo (%)"}
                                </p>
                            </div>
                        </div>

                        {/* Card 4: SKUs na Meta */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-muted/20 border-b border-border flex items-center justify-between gap-1 shrink-0">
                                <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Produtos na Meta</span>
                            </div>
                            <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between">
                                <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
                                    {summaryKpis.totalProducts} <span className="text-xs font-normal text-muted-foreground font-sans">SKUs</span>
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    {periods.length} períodos semanais
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Loading ── */}
                {isLoading && (
                    <div className="flex items-center justify-center h-48 border border-border rounded-lg bg-card border-dashed mb-6">
                        <div className="text-center space-y-3 text-muted-foreground">
                            <div className="rounded-full h-8 w-8 border-2 border-primary border-t-transparent animate-spin mx-auto" />
                            <p className="text-xs font-medium">Carregando metas de vendas...</p>
                        </div>
                    </div>
                )}

                {/* ── Content ── */}
                {!isLoading && (
                    <>
                        {!hasGoal && (
                            <div className="text-center py-20 border-2 border-border border-dashed rounded-lg bg-card mb-6">
                                <div className="w-12 h-12 rounded-full bg-muted/50 border border-border flex items-center justify-center mx-auto mb-4 text-muted-foreground">
                                    <Target className="w-6 h-6" />
                                </div>
                                <h3 className="text-base font-semibold text-foreground mb-1 font-display">
                                    Nenhuma meta definida para este mês
                                </h3>
                                <p className="text-xs text-muted-foreground mb-6 max-w-sm mx-auto">
                                    Comece puxando os volumes previstos do S&OP ou adicione produtos manualmente para projetar preços e margens semanais.
                                </p>
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                                    <ImportSOPDialog 
                                        selectedPeriod={selectedPeriod} 
                                        onImport={handleImportSOP}
                                        trigger={
                                            <Button
                                                disabled={periods.length === 0}
                                                variant="outline"
                                                className="min-h-11 sm:h-8 gap-1.5 px-3.5 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                                            >
                                                <Download className="w-3.5 h-3.5 text-primary" /> Puxar do S&OP
                                            </Button>
                                        }
                                    />
                                    <Button
                                        onClick={() => setAddDialogOpen(true)}
                                        disabled={periods.length === 0}
                                        variant="outline"
                                        className="min-h-11 sm:h-8 gap-1.5 px-3.5 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5 text-primary" /> Adicionar Produto
                                    </Button>
                                </div>
                            </div>
                        )}

                        {hasGoal && (
                            <div className="w-full">
                                {/* 3. Line/Bar Chart on Top: Ritmo de Vendas (Full Width) */}
                                <LunetaPerformanceChart
                                    periods={periods}
                                    products={products}
                                    performanceData={performanceData as any}
                                    currentPeriodNumber={currentPeriodNumber}
                                />

                                {/* 4. Products Table + Side Panel Grid (8 cols / 4 cols) */}
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 w-full mb-6 sm:mb-8 items-start">
                                    {/* Left Column: Tabela de Metas & Canais (8 cols) */}
                                    <div className="lg:col-span-8 min-w-0">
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
                                            onTagUpdate={handleTagUpdate}
                                            marketplaces={marketplaceConfigs || {}}
                                            selectedSku={selectedSku}
                                            onSelectSku={setSelectedSku}
                                        />
                                    </div>

                                    {/* Right Column: Painel de IA Executiva / Diagnóstico do SKU / Log de Atividades (4 cols) */}
                                    <div className="lg:col-span-4 min-w-0 lg:sticky lg:top-20">
                                        <LunetaSidePanel
                                            selectedPeriod={selectedPeriod}
                                            selectedSku={selectedSku}
                                            onSelectSku={setSelectedSku}
                                            products={products}
                                            periods={periods}
                                            currentPeriodNumber={currentPeriodNumber}
                                            performanceData={performanceData as any}
                                        />
                                    </div>
                                </div>
                            </div>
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
