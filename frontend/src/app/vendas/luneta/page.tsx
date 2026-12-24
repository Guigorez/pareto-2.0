'use client'

import { useState, useMemo, useEffect, useRef, type ComponentProps } from "react"
import Link from "next/link"
import {
    Calendar, Plus, Target, AlertTriangle,
    Save, ChevronDown, ChevronRight, History, Check,
    Gauge, CalendarDays, MessageSquare, Trash2, X
} from "lucide-react"
import { BareButton, Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
    Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
    useGoalByPeriod, useGoalPeriods,
    useGoalCycles, saveGoal, deleteGoal, useGoalPerformance
} from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { cn } from "@/lib/utils"
import { LunetaTable, calcMarketplaceMargins, type LunetaProduct, type LunetaPeriod, suggestSpendMargin, getProductStrategy } from "@/components/modules/sales/goals/LunetaTable"
import { LunetaPerformanceChart } from "@/components/modules/sales/goals/LunetaPerformanceChart"
import { LunetaTrackingTable } from "@/components/modules/sales/goals/LunetaTrackingTable"
import { calcMarketplacePrices, distributeVolume, reconcileWeeklyVolumes, sumWeeklyVolumes, weeklyVolumesFromConfig } from "@/components/modules/sales/goals/goal-utils"
import { resolveBilledWeightKg } from "@/lib/marketplace-rules"
import { AddProductDialog } from "@/components/modules/sales/goals/AddProductDialog"
import { useProductProfileCatalog, useUpsertProductProfile, type ProductProfileCatalogItem } from "@/hooks/use-product-profile"
import styles from "./luneta.module.css"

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

type TablePerformanceData = ComponentProps<typeof LunetaTable>['performanceData']

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtPct = (value: number | null) =>
    value === null ? '—' : `${value.toFixed(1).replace('.', ',')}%`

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
                <BareButton type="button" className={cn(styles.coastButton, styles.coastMonthButton)}>
                    <Calendar className="size-[15px] shrink-0" aria-hidden="true" />
                    <span className="truncate">{formatLabel(value)}</span>
                    <ChevronDown
                        className={cn(styles.monthChevron, "size-3.5 shrink-0", open && styles.monthChevronOpen)}
                        aria-hidden="true"
                    />
                </BareButton>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-1.5 bg-[var(--aurora-canvas)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] rounded-xl shadow-lg">
                <div className="px-2 py-1 text-[11px] font-medium text-[var(--aurora-muted)]">
                    Selecione o mês
                </div>
                <div className={cn(styles.monthMenuList, "max-h-56 overflow-y-auto space-y-0.5 mt-1")}>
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
                                    styles.monthOption,
                                    "text-xs cursor-pointer text-left",
                                    isSelected
                                        ? "bg-[var(--aurora-hover)] text-[var(--aurora-ink)] font-semibold"
                                        : "text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]"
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

    const [historyOpen, setHistoryOpen] = useState(false)
    const handlePeriodChange = (newPeriod: string) => {
        if (newPeriod === selectedPeriod) {
            setHistoryOpen(false)
            return
        }
        if (hasChanges) {
            const confirmed = window.confirm("Há alterações não salvas na meta deste período. Deseja trocar de mês e descartar as alterações?")
            if (!confirmed) return
        }
        setHasChanges(false)
        setSelectedPeriod(newPeriod)
        setHistoryOpen(false)
    }
    const [isSaving, setIsSaving] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [addDialogOpen, setAddDialogOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [initialized, setInitialized] = useState(false)
    const [activeTab, setActiveTab] = useState<'tracking' | 'monthly'>('tracking')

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

    const imageUrlMap = useMemo(() => {
        const m: Record<string, string | null> = {};
        (catalogData as ProductProfileCatalogItem[]).forEach((item) => {
            if (item.product_sku) {
                m[item.product_sku.trim()] = item.image_url ?? null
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

    const [trackingViewMode, setTrackingViewMode] = useState<'volume' | 'revenue'>('volume')
    const periodsKey = useMemo(
        () => periods.map((period) => `${period.number}:${period.start}:${period.end}`).join('|'),
        [periods]
    )
    const trackingDefaultPeriod = currentPeriodNumber && periods.some((period) => period.number === currentPeriodNumber)
        ? currentPeriodNumber
        : null
    const [trackingPeriodSelection, setTrackingPeriodSelection] = useState<{ key: string; period: number | null }>(
        () => ({ key: periodsKey, period: trackingDefaultPeriod })
    )
    const trackingSelectedPeriod = trackingPeriodSelection.key === periodsKey
        ? trackingPeriodSelection.period
        : trackingDefaultPeriod
    const setTrackingSelectedPeriod = (period: number | null) =>
        setTrackingPeriodSelection({ key: periodsKey, period })
    const [focusedEditSku, setFocusedEditSku] = useState<string | null>(null)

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
                    volume?: number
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
                    imageUrl: imageUrlMap[sku] ?? null,
                    stock,
                    cost,
                    taxCredit,
                    billedWeightKg,
                    targetVolume: p.target_volume,
                    weeklyTargetVolumes: weeklyVolumesFromConfig(p.target_volume, weeklyConfig, periods.length > 0 ? periods.length : weeklyConfig.length),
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
    }, [savedGoal, inventory, periods, goalLoading, periodsLoading, inventoryLoading, selectedPeriod, financialConfigs, marketplaceConfigs, taxCreditMap, billedWeightMap, leadTimeMap, tagsMap, imageUrlMap])

    useEffect(() => {
        if (
            Object.keys(taxCreditMap).length === 0
            && Object.keys(billedWeightMap).length === 0
            && Object.keys(imageUrlMap).length === 0
        ) return
        setProducts(prev => prev.map(p => ({
            ...p,
            taxCredit: taxCreditMap[p.sku?.trim()] || 0,
            billedWeightKg: billedWeightMap[p.sku?.trim()] ?? null,
            imageUrl: p.imageUrl ?? imageUrlMap[p.sku?.trim()] ?? null
        })))
    }, [taxCreditMap, billedWeightMap, imageUrlMap])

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
            const targetVolume = Math.max(0, Math.round(value))
            next[idx] = {
                ...next[idx],
                targetVolume,
                weeklyTargetVolumes: reconcileWeeklyVolumes(targetVolume, next[idx].weeklyTargetVolumes, periods.length),
            }
            return next
        })
        setHasChanges(true)
    }

    const handleWeeklyVolumeChange = (idx: number, periodIndex: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            const weeklyVolumes = [...(next[idx].weeklyTargetVolumes || [])]
            weeklyVolumes[periodIndex] = Math.max(0, Math.round(value))
            next[idx] = {
                ...next[idx],
                weeklyTargetVolumes: weeklyVolumes,
                // Editing one week reconciles the month: the target is always the
                // sum of the weekly distribution, matching what the server stores.
                targetVolume: sumWeeklyVolumes(weeklyVolumes),
            }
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
            imageUrl: imageUrlMap[sku] ?? null,
            stock,
            cost: item.cost || item.cost_price || 0,
            taxCredit: taxCreditMap[sku] || 0,
            targetVolume,
            weeklyTargetVolumes: distributeVolume(targetVolume, periods.length),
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
                // Persist exactly the editable weekly distribution; the month total
                // is its sum, the same rule the backend applies on load.
                const vols = periods.length > 0
                    ? reconcileWeeklyVolumes(p.targetVolume, p.weeklyTargetVolumes, periods.length)
                    : []
                const savedTargetVolume = vols.length > 0
                    ? sumWeeklyVolumes(vols)
                    : p.targetVolume
                return {
                    material_id: parseInt(p.materialId),
                    product_code: p.sku,
                    product_name: p.name,
                    target_volume: savedTargetVolume,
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
        setIsDeleting(true)
        try {
            await deleteGoal(selectedPeriod)
            await queryClient.invalidateQueries({ queryKey: ['goal'] })
            await queryClient.invalidateQueries({ queryKey: ['goal-cycles'] })
            setProducts([])
            setHasChanges(false)
            setDeleteDialogOpen(false)
        } catch (error) {
            console.error("Failed to delete:", error)
        } finally {
            setIsDeleting(false)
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
    const cycleList = cycles as GoalCycle[]
    const periodCount = periods.length > 0 ? periods.length : 4

    const saveButton = (className: string) => (
        <BareButton
            type="button"
            onClick={() => handleSave("active")}
            disabled={!hasChanges || isSaving || products.length === 0}
            className={className}
        >
            {isSaving ? (
                <Spinner size="xs" variant="current" />
            ) : (
                <Save className="size-[15px]" aria-hidden="true" />
            )}
            {isSaving ? "Salvando…" : "Salvar alterações"}
        </BareButton>
    )

    const historyDialog = cycleList.length > 0 ? (
        <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
            <DialogTrigger asChild>
                <BareButton type="button" className={styles.coastButton}>
                    <History className="size-[15px]" aria-hidden="true" />
                    Histórico
                </BareButton>
            </DialogTrigger>
            <DialogContent
                showCloseButton={false}
                overlayClassName={styles.historyOverlay}
                className={styles.historyDialog}
            >
                <DialogHeader className={styles.historyHeader}>
                    <div className={styles.historyHeading}>
                        <DialogTitle className={styles.historyTitle}>
                            Histórico de Metas
                        </DialogTitle>
                        <DialogDescription className={styles.historyDescription}>
                            Visualize e acesse todos os ciclos de metas configurados.
                        </DialogDescription>
                    </div>
                    <DialogClose asChild>
                        <button
                            type="button"
                            className={styles.historyClose}
                            aria-label="Fechar"
                            title="Fechar"
                        >
                            <X className="size-4" aria-hidden="true" />
                        </button>
                    </DialogClose>
                </DialogHeader>

                <div className={styles.historyTableWrap}>
                    <table className={styles.historyTable} aria-label="Histórico de metas por período">
                        <thead>
                            <tr>
                                <th scope="col" className={styles.historyColPeriod}>Período</th>
                                <th scope="col" className={styles.historyColNumber}>Volume</th>
                                <th scope="col" className={styles.historyColNumber}>Meta</th>
                                <th scope="col" className={styles.historyColNumber}>Realizado</th>
                                <th scope="col" className={styles.historyColChevron}>
                                    <span className="sr-only">Abrir período</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {cycleList.map((cycle) => {
                                const isActive = cycle.period === selectedPeriod
                                const openCycle = () => handlePeriodChange(cycle.period)
                                return (
                                    <tr
                                        key={cycle.id}
                                        className={cn(styles.historyRow, isActive && styles.historyRowActive)}
                                        aria-current={isActive ? "true" : undefined}
                                        tabIndex={0}
                                        onClick={openCycle}
                                        onKeyDown={(event) => {
                                            if (event.target !== event.currentTarget) return
                                            if (event.key === "Enter" || event.key === " ") {
                                                event.preventDefault()
                                                openCycle()
                                            }
                                        }}
                                    >
                                        <th scope="row" className={styles.historyPeriod}>
                                            <span className={styles.historyPeriodText}>
                                                {cycle.month_name} {cycle.year}
                                            </span>
                                            {isActive && (
                                                <span className={styles.historyCurrent}>Atual</span>
                                            )}
                                        </th>
                                        <td className={cn(styles.historyCell, styles.historyCellNumber)}>
                                            {cycle.target_items.toLocaleString("pt-BR")}
                                        </td>
                                        <td className={cn(styles.historyCell, styles.historyCellNumber)}>
                                            {fmt.format(cycle.target_revenue)}
                                        </td>
                                        <td className={cn(styles.historyCell, styles.historyCellNumber, styles.historyCellReal)}>
                                            {fmt.format(cycle.actual_revenue || 0)}
                                        </td>
                                        <td className={cn(styles.historyCell, styles.historyCellChevron)} aria-hidden="true">
                                            <ChevronRight className="size-3.5" />
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>

                <DialogFooter className={styles.historyFooter}>
                    <span className={styles.historyHint}>
                        Tab navega entre os ciclos · Enter abre
                    </span>
                    <DialogClose asChild>
                        <button type="button" className={styles.historyDone}>
                            Fechar
                        </button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    ) : null

    return (
        <div className={styles.page} data-aurora-full-bleed="true">
            <header className={styles.coast}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: "url(/aurora/paisagens/metas-claro.svg)" }} />
                    <div style={{ backgroundImage: "url(/aurora/paisagens/metas-escuro.svg)" }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Metas de venda</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=comercial"
                            className={styles.teamButton}
                            title="Conversar em #comercial"
                        >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            <span>comercial</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        <MonthPicker
                            value={selectedPeriod}
                            options={monthOptions}
                            onChange={handlePeriodChange}
                        />

                        {historyDialog}

                        <BareButton
                            type="button"
                            onClick={() => setAddDialogOpen(true)}
                            disabled={isLoading || periods.length === 0}
                            className={styles.coastButton}
                        >
                            <Plus className="size-[15px]" aria-hidden="true" />
                            Produto
                        </BareButton>

                        {hasGoal && hasChanges && (
                            <BareButton
                                type="button"
                                onClick={() => handleSave("active")}
                                disabled={isSaving || products.length === 0}
                                className={cn(styles.coastButton, styles.coastButtonPrimary)}
                            >
                                {isSaving ? (
                                    <Spinner size="xs" variant="current" />
                                ) : (
                                    <Save className="size-[15px]" aria-hidden="true" />
                                )}
                                {isSaving ? "Salvando…" : "Salvar alterações"}
                            </BareButton>
                        )}

                        {hasGoal && !hasChanges && (
                            <span className={styles.coastSaved}>
                                <Check className="size-3.5" aria-hidden="true" />
                                Meta salva
                            </span>
                        )}
                    </div>
                </div>
            </header>

            <div id="luneta-content" className={styles.goalsBody}>
                {/* ── Loading ── */}
                {isLoading && (
                    <div className={styles.loading}>
                        <Spinner size="lg" />
                        <p>Carregando metas de vendas…</p>
                    </div>
                )}

                {!isLoading && !hasGoal && (
                    <section className={styles.emptyStage} aria-labelledby="luneta-empty-title">
                        <div className={styles.emptyCard}>
                            <div className={styles.emptyEmblem} aria-hidden="true">
                                <Target className="size-7" strokeWidth={1.6} />
                            </div>
                            <p className={styles.emptyKicker}>Metas de venda</p>
                            <h2 id="luneta-empty-title" className={styles.emptyTitle}>
                                Nenhuma meta definida para este mês
                            </h2>
                            <p className={styles.emptyDescription}>
                                Adicione os produtos manualmente e defina a meta de cada um para começar.
                            </p>
                            <div className={styles.emptyActions}>
                                <BareButton
                                    type="button"
                                    onClick={() => setAddDialogOpen(true)}
                                    disabled={periods.length === 0}
                                    className={styles.emptyPrimary}
                                >
                                    <Plus className="size-[15px]" aria-hidden="true" />
                                    Adicionar manualmente
                                </BareButton>
                            </div>
                        </div>
                    </section>
                )}

                {!isLoading && hasGoal && (
                    <>
                        <div className={styles.planTabs} role="tablist" aria-label="Visões de metas">
                            <BareButton
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'tracking'}
                                className={cn(styles.planTab, activeTab === 'tracking' && styles.planTabActive)}
                                onClick={() => setActiveTab('tracking')}
                            >
                                <Gauge className="size-4" aria-hidden="true" />
                                Acompanhamento
                            </BareButton>
                            <BareButton
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'monthly'}
                                className={cn(styles.planTab, activeTab === 'monthly' && styles.planTabActive)}
                                onClick={() => setActiveTab('monthly')}
                            >
                                <CalendarDays className="size-4" aria-hidden="true" />
                                Meta mensal
                            </BareButton>
                        </div>

                        {activeTab === 'tracking' && (
                            <div role="tabpanel" aria-label="Acompanhamento" className={styles.tabPanel}>
                                <LunetaPerformanceChart
                                    periods={periods}
                                    products={products}
                                    performanceData={performanceData as any}
                                    currentPeriodNumber={currentPeriodNumber}
                                    viewMode={trackingViewMode}
                                    onViewModeChange={setTrackingViewMode}
                                    selectedPeriod={trackingSelectedPeriod}
                                    onSelectedPeriodChange={setTrackingSelectedPeriod}
                                />
                                <div className={styles.tableWrap}>
                                    <LunetaTrackingTable
                                        products={products}
                                        periods={periods}
                                        performanceData={performanceData as any}
                                        viewMode={trackingViewMode}
                                        selectedPeriod={trackingSelectedPeriod}
                                        onEditGoals={() => {
                                            setFocusedEditSku(null)
                                            setActiveTab('monthly')
                                        }}
                                        onSelectProduct={(sku) => {
                                            setFocusedEditSku(sku)
                                            setActiveTab('monthly')
                                        }}
                                    />
                                </div>
                            </div>
                        )}

                        {activeTab === 'monthly' && (
                            <div role="tabpanel" aria-label="Meta mensal" className={styles.tabPanel}>
                                <div className={styles.planLead}>
                                    <div>
                                        <h2>Meta mensal</h2>
                                        <p>O volume de cada produto será dividido entre os {periodCount} períodos.</p>
                                    </div>
                                    <div className={styles.planLeadActions}>
                                        <BareButton
                                            type="button"
                                            onClick={() => setAddDialogOpen(true)}
                                            disabled={isLoading || periods.length === 0}
                                            className={styles.planAction}
                                        >
                                            <Plus className="size-[15px]" aria-hidden="true" />
                                            Produto
                                        </BareButton>
                                        {hasChanges && saveButton(styles.planAction)}
                                        <BareButton
                                            type="button"
                                            onClick={() => setDeleteDialogOpen(true)}
                                            disabled={isSaving}
                                            className={styles.planDanger}
                                        >
                                            <Trash2 className="size-[15px]" aria-hidden="true" />
                                            Excluir meta
                                        </BareButton>
                                    </div>
                                </div>

                                <div className={styles.planTotals}>
                                    <div className={styles.planMetric}>
                                        <span className={styles.planMetricLabel}>Volume previsto</span>
                                        <strong className={styles.planMetricNumber}>
                                            {summaryKpis.totalTargetVolume.toLocaleString("pt-BR")} un.
                                        </strong>
                                    </div>
                                    <div className={styles.planMetric}>
                                        <span className={styles.planMetricLabel}>Receita prevista</span>
                                        <strong className={styles.planMetricNumber}>
                                            {fmt.format(summaryKpis.totalProjectedRevenue)}
                                        </strong>
                                    </div>
                                    <div className={styles.planMetric}>
                                        <span className={styles.planMetricLabel}>Realizado</span>
                                        <strong className={styles.planMetricNumber}>
                                            {fmt.format(summaryKpis.totalActualRevenue)}
                                        </strong>
                                        <span className={styles.planMetricNote}>
                                            {summaryKpis.totalRealVolume.toLocaleString("pt-BR")} un. vendidas
                                        </span>
                                    </div>
                                    <div className={styles.planMetric}>
                                        <span className={styles.planMetricLabel}>Margem prevista</span>
                                        <strong className={styles.planMetricNumber}>
                                            {fmtPct(summaryKpis.avgMarginPct)}
                                        </strong>
                                        <span className={styles.planMetricNote}>
                                            Margem real {fmtPct(summaryKpis.actualMarginPct)}
                                        </span>
                                    </div>
                                </div>

                                <div className={styles.tableWrap}>
                                    <LunetaTable
                                        products={products}
                                        periods={periods}
                                        currentPeriodNumber={currentPeriodNumber}
                                        onVolumeChange={handleVolumeChange}
                                        onWeeklyVolumeChange={handleWeeklyVolumeChange}
                                        onMarginChange={handleMarginChange}
                                        onSpendMarginChange={handleSpendMarginChange}
                                        onTargetPriceChange={handleTargetPriceChange}
                                        onRemoveProduct={handleRemoveProduct}
                                        performanceData={performanceData as TablePerformanceData}
                                        calculationMode={calculationMode}
                                        onCalculationModeChange={setCalculationMode}
                                        onTagUpdate={handleTagUpdate}
                                        marketplaces={marketplaceConfigs || {}}
                                        initialExpandedSku={focusedEditSku}
                                    />
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ── Dialogs ── */}
            <AddProductDialog
                open={addDialogOpen}
                onOpenChange={setAddDialogOpen}
                inventory={inventory}
                existingIds={products.map(p => p.materialId)}
                onAdd={handleAddProduct}
            />

            <AlertDialog
                open={deleteDialogOpen}
                onOpenChange={(open) => {
                    if (!isDeleting) setDeleteDialogOpen(open)
                }}
            >
                <AlertDialogContent className="max-w-md gap-0 overflow-hidden rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-xl">
                    <div className="space-y-4 p-6">
                        <div
                            className="flex size-10 items-center justify-center rounded-full bg-rose-500/10 text-rose-600 dark:bg-rose-400/10 dark:text-rose-400"
                            aria-hidden="true"
                        >
                            <AlertTriangle className="size-[18px]" strokeWidth={1.75} />
                        </div>
                        <AlertDialogHeader className="gap-1.5 text-left">
                            <AlertDialogTitle className="font-[var(--aurora-serif)] text-xl font-normal leading-tight tracking-tight text-[var(--aurora-ink)]">
                                Excluir Meta
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-xs leading-relaxed text-[var(--aurora-muted)]">
                                Tem certeza que deseja excluir toda a meta deste mês? Esta ação não pode ser desfeita.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                    </div>
                    <AlertDialogFooter className="flex flex-col-reverse gap-2 border-t border-[var(--aurora-line)] bg-[var(--aurora-panel)] px-6 py-4 sm:flex-row sm:justify-end">
                        <AlertDialogCancel
                            variant="outline"
                            size="sm"
                            disabled={isDeleting}
                            className="border border-[var(--aurora-line)] bg-transparent text-[var(--aurora-ink)] shadow-none hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] dark:border-[var(--aurora-line)] dark:bg-transparent dark:text-[var(--aurora-ink)] dark:hover:bg-[var(--aurora-hover)]"
                        >
                            Cancelar
                        </AlertDialogCancel>
                        <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={handleDelete}
                            disabled={isDeleting}
                            className="bg-rose-600 text-white shadow-none hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-700"
                        >
                            {isDeleting ? "Excluindo…" : "Excluir"}
                        </Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
