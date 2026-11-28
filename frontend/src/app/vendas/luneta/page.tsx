'use client'

import { useState, useMemo, useEffect, useRef } from "react"
import {
    Calendar, Plus, Target, TrendingUp,
    Save, ChevronDown, History, Tag, Download
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { KpiCard, KpiGrid } from "@/components/layout/page"
import { Spinner } from "@/components/ui/spinner"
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
import { calcMarketplacePrices, distributeVolume } from "@/components/modules/sales/goals/goal-utils"
import { resolveBilledWeightKg } from "@/lib/marketplace-rules"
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

// distributeVolume imported from goal-utils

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
                    className="w-full sm:w-auto min-w-0 sm:min-w-[155px] justify-between"
                >
                    <div className="flex items-center gap-1.5 truncate">
                        <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{formatLabel(value)}</span>
                    </div>
                    <ChevronDown className={cn("w-3.5 h-3.5 opacity-60 transition-transform shrink-0 ml-0.5", open && "rotate-180")} />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1.5 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-lg">
                <div className="px-2 py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Selecione o mês
                </div>
                <div className="max-h-56 overflow-y-auto space-y-0.5 mt-1">
                    {options.map(m => {
                        const isSelected = m === value
                        return (
                            <Button
                                type="button"
                                variant="ghost"
                                size="menu"
                                key={m}
                                onClick={() => {
                                    onChange(m)
                                    setOpen(false)
                                }}
                                className={cn(
                                    "text-xs transition-colors cursor-pointer text-left",
                                    isSelected
                                        ? "bg-muted text-foreground font-semibold"
                                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                                )}
                            >
                                <span>{formatLabel(m)}</span>
                            </Button>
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
    const [hasChanges, setHasChanges] = useState(false)

    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (hasChanges) {
                e.preventDefault()
                e.returnValue = ""
            }
        }
        window.addEventListener("beforeunload", handleBeforeUnload)
        return () => window.removeEventListener("beforeunload", handleBeforeUnload)
    }, [hasChanges])

    const handlePeriodChange = (newPeriod: string) => {
        if (newPeriod === selectedPeriod) return
        if (hasChanges) {
            const confirmed = window.confirm("Há alterações não salvas na meta deste período. Deseja trocar de mês e descartar as alterações?")
            if (!confirmed) return
        }
        setHasChanges(false)
        setSelectedPeriod(newPeriod)
    }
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

    const billedWeightMap = useMemo(() => {
        const m: Record<string, number | null> = {};
        (catalogData as ProductProfileCatalogItem[]).forEach((item) => {
            if (item.product_sku) {
                m[item.product_sku.trim()] = resolveBilledWeightKg(
                    item.weight_kg,
                    item.length_cm,
                    item.width_cm,
                    item.height_cm
                )
            }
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

    const [calculationMode, setCalculationMode] = useState<'margin' | 'price'>('price')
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
                const billedWeightKg = billedWeightMap[sku] ?? null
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
                    billedWeightKg,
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
                                const margins = calcMarketplaceMargins(w.price, cost, taxCredit, financialConfigs, marketplaceConfigs || {}, billedWeightKg)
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
    }, [savedGoal, inventory, periods, goalLoading, periodsLoading, inventoryLoading, selectedPeriod, financialConfigs, marketplaceConfigs, taxCreditMap, billedWeightMap])

    useEffect(() => {
        if (Object.keys(taxCreditMap).length === 0 && Object.keys(billedWeightMap).length === 0) return
        setProducts(prev => prev.map(p => ({
            ...p,
            taxCredit: taxCreditMap[p.sku?.trim()] || 0,
            billedWeightKg: billedWeightMap[p.sku?.trim()] ?? null
        })))
    }, [taxCreditMap, billedWeightMap])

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

            const targetSku = (row.product_sku || row.sku || "").trim().toUpperCase()
            const existingIndex = newProducts.findIndex(p => (p.sku || "").trim().toUpperCase() === targetSku)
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
                            const calculatedPrices = calcMarketplacePrices(targetMargin, p.cost, p.taxCredit, financialConfigs, marketplaceConfigs || {}, p.billedWeightKg)
                            const sitePrice = calculatedPrices.find(cp => cp.id === 'mgl')?.price || 0
                            savedPrice = Number(sitePrice.toFixed(2))
                        } else {
                            if (savedPrice > 0 && p.cost > 0) {
                                const margins = calcMarketplaceMargins(savedPrice, p.cost, p.taxCredit, financialConfigs, marketplaceConfigs || {}, p.billedWeightKg)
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
        let totalActualMarginAmount = 0
        let totalActualMarginRevenue = 0

        products.forEach(p => {
            totalTargetVolume += p.targetVolume || 0
            const perf = (performanceData as any)?.products?.find((pr: any) => pr.product_code?.trim() === p.sku?.trim())
            const realVol = perf?.periods?.reduce((sum: number, period: any) => sum + (period.real_vol || 0), 0) || 0
            totalRealVolume += realVol

            perf?.periods?.forEach((period: any) => {
                const revenue = (period.real_vol || 0) * (period.real_price || 0)
                if (period.margin_percent !== null && period.margin_percent !== undefined && revenue > 0) {
                    totalActualMarginAmount += period.margin_percent * revenue
                    totalActualMarginRevenue += revenue
                }
            })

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
        const actualMarginPct = totalActualMarginRevenue > 0 ? totalActualMarginAmount / totalActualMarginRevenue : null
        const volumeProgressPct = totalTargetVolume > 0 ? (totalRealVolume / totalTargetVolume) * 100 : 0

        return {
            totalProducts: products.length,
            totalTargetVolume,
            totalRealVolume,
            volumeProgressPct,
            totalProjectedRevenue,
            totalActualRevenue,
            avgMarginPct,
            actualMarginPct,
        }
    }, [products, performanceData, cycles, selectedPeriod])

    const isLoading = goalLoading || periodsLoading || !initialized
    const hasGoal = products.length > 0

    return (
        <div className="relative overflow-hidden transition-colors">
            <div id="luneta-content" className="relative z-10 text-foreground animate-page-enter bg-transparent rounded-xl min-w-0 w-full mx-auto">
                {/* 1. Header & Actions Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 flex-wrap mb-5 sm:mb-6">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                            Metas de Venda
                        </h1>
                    </div>

                    <div
                        data-slot="page-actions"
                        className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto"
                    >
                        <MonthPicker
                            value={selectedPeriod}
                            options={monthOptions}
                            onChange={handlePeriodChange}
                        />

                        {/* History Dialog */}
                        {(cycles as GoalCycle[]).length > 0 && (
                            <Dialog>
                                <DialogTrigger asChild>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="w-full sm:w-auto"
                                    >
                                        <History className="w-3.5 h-3.5 text-primary" />
                                        Histórico
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="w-full max-w-xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl">
                                    <DialogHeader>
                                        <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                                            <TrendingUp className="h-4 w-4 text-primary" />
                                            Histórico de Metas
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-muted-foreground">
                                            Visualize e acesse todos os ciclos de metas configurados.
                                        </DialogDescription>
                                    </DialogHeader>

                                    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                                        <Table>
                                            <TableHeader className="bg-zinc-50/50 dark:bg-zinc-900/30">
                                                <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-transparent">
                                                    <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Período</TableHead>
                                                    <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Vol</TableHead>
                                                    <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Meta R$</TableHead>
                                                    <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Real R$</TableHead>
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
                                                        onClick={() => handlePeriodChange(cycle.period)}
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
                                                className="w-full sm:w-auto"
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
                                    className="w-full sm:w-auto"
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
                            className="w-full sm:w-auto"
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
                                    "w-full sm:w-auto transition-all",
                                    hasChanges
                                        ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20"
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
                    <KpiGrid cols={3}>
                        <KpiCard
                            title="Faturamento de Vendas"
                            value={
                                <>
                                    {fmt.format(summaryKpis.totalActualRevenue)}{" "}
                                    <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 font-sans">
                                        de {fmt.format(summaryKpis.totalProjectedRevenue)} previsto
                                    </span>
                                </>
                            }
                            animateValue={false}
                            subtitle={
                                <span className="block w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden mt-1">
                                    <span
                                        className="block bg-emerald-500 h-full rounded-full transition-all duration-500"
                                        style={{ width: `${summaryKpis.totalProjectedRevenue > 0 ? Math.max(0, Math.min((summaryKpis.totalActualRevenue / summaryKpis.totalProjectedRevenue) * 100, 100)) : 0}%` }}
                                    />
                                </span>
                            }
                        />

                        <KpiCard
                            title="Volume de Vendas"
                            value={
                                <>
                                    {summaryKpis.totalRealVolume.toLocaleString("pt-BR")}{" "}
                                    <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 font-sans">
                                        de {summaryKpis.totalTargetVolume.toLocaleString("pt-BR")} un previstas
                                    </span>
                                </>
                            }
                            animateValue={false}
                            subtitle={
                                <span className="block w-full bg-zinc-100 dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden mt-1">
                                    <span
                                        className="block bg-emerald-500 h-full rounded-full transition-all duration-500"
                                        style={{ width: `${Math.min(summaryKpis.volumeProgressPct, 100)}%` }}
                                    />
                                </span>
                            }
                        />

                        <KpiCard
                            title="Margem Média Real"
                            value={
                                <>
                                    {summaryKpis.actualMarginPct === null ? "—" : `${summaryKpis.actualMarginPct.toFixed(1).replace(".", ",")}%`}{" "}
                                    <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 font-sans">
                                        de {summaryKpis.avgMarginPct.toFixed(1).replace(".", ",")}% previsto
                                    </span>
                                </>
                            }
                            animateValue={false}
                        />

                    </KpiGrid>
                )}

                {/* ── Loading ── */}
                {isLoading && (
                    <div className="flex items-center justify-center h-48 border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#131316] shadow-xs mb-6">
                        <div className="text-center space-y-3 text-muted-foreground">
                            <Spinner size="lg" className="mx-auto" />
                            <p className="text-xs font-medium">Carregando metas de vendas...</p>
                        </div>
                    </div>
                )}

                {/* ── Content ── */}
                {!isLoading && (
                    <>
                        {!hasGoal && (
                            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs mb-6">
                                <EmptyState
                                    icon={<Target />}
                                    title="Nenhuma meta definida para este mês"
                                    description="Comece puxando os volumes previstos do S&OP ou adicione produtos manualmente para projetar preços e margens semanais."
                                    action={
                                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                                            <ImportSOPDialog
                                                selectedPeriod={selectedPeriod}
                                                onImport={handleImportSOP}
                                                trigger={
                                                    <Button
                                                        disabled={periods.length === 0}
                                                        variant="outline"
                                                        size="sm"
                                                        className="cursor-pointer"
                                                    >
                                                        <Download className="w-3.5 h-3.5 text-primary" /> Puxar do S&OP
                                                    </Button>
                                                }
                                            />
                                            <Button
                                                onClick={() => setAddDialogOpen(true)}
                                                disabled={periods.length === 0}
                                                variant="default"
                                                size="sm"
                                                className="cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5" /> Adicionar Produto
                                            </Button>
                                        </div>
                                    }
                                />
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

                                <div className="w-full mb-6 sm:mb-8">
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
                                    />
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
