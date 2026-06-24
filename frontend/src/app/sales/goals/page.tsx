'use client'

import { useState, useMemo, useEffect, useRef } from "react"
import {
    Calendar, Plus, Target, TrendingUp,
    Save, CheckCircle, List, Check, ChevronDown, History
} from "lucide-react"
import {
    Table, TableBody, TableCell, TableHead,
    TableHeader, TableRow
} from "@/components/ui/table"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
    useGoalByPeriod, useGoalPeriods, useGoalProgress,
    useGoalCycles, saveGoal, deleteGoal, useGoalPerformance
} from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import { useFinancialConfigs } from "@/hooks/use-app-config"
import { cn } from "@/lib/utils"
import { LunetaTable, type LunetaProduct, type LunetaPeriod } from "@/components/modules/sales/goals/LunetaTable"
import { AddProductDialog } from "@/components/modules/sales/goals/AddProductDialog"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"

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
                className="flex items-center gap-2 border border-slate-200 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-700 text-[13px] min-w-[160px] shadow-sm"
            >
                <Calendar className="h-4 w-4 text-blue-600 shrink-0" />
                <span className="flex-1 text-left truncate tracking-wide">{formatLabel(value)}</span>
                <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", open && "rotate-180")} />
            </button>

            {open && (
                <div className="absolute left-0 top-full z-50 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl animate-in fade-in-0 zoom-in-95">
                    <div className="max-h-[280px] overflow-y-auto scrollbar-thin">
                        {options.map(m => (
                            <button
                                key={m}
                                onClick={() => { onChange(m); setOpen(false) }}
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] cursor-default transition-colors",
                                    m === value
                                        ? "bg-blue-50 text-blue-700 font-medium"
                                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                                )}
                            >
                                <Check className={cn("h-3.5 w-3.5 shrink-0 text-blue-600", m === value ? "opacity-100" : "opacity-0")} />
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
   COMMAND CENTER
   ═══════════════════════════════════════════════════════ */

function CommandCenter({ period }: { period: string }) {
    const { data: progressData, isLoading } = useGoalProgress(period)

    if (isLoading) return <div className="h-24 animate-pulse bg-slate-100 rounded-2xl" />
    if (!progressData || progressData.goal_status === "none") return null

    const {
        total_target_volume, total_sold_volume, total_actual_revenue, total_actual_margin_pct, progress_pct, days_remaining
    } = progressData

    const isSuccess = progress_pct >= 100

    return (
        <div className="bg-slate-900 border-none shadow-xl overflow-hidden relative rounded-2xl mb-8">
            <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
            <div className="p-6 md:p-8 relative z-10">
                <div className="flex flex-col md:flex-row items-center gap-8">
                    {/* Gauge */}
                    <div className="relative w-28 h-28 flex-shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full transform -rotate-90">
                            <circle cx="56" cy="56" r="48" fill="none" stroke="currentColor" strokeWidth="8" className="text-white/10" />
                            <circle
                                cx="56" cy="56" r="48" fill="none" stroke="currentColor" strokeWidth="8"
                                className={isSuccess ? "text-emerald-400" : "text-blue-500"}
                                strokeDasharray="301"
                                strokeDashoffset={301 - (301 * Math.min(progress_pct, 100)) / 100}
                                strokeLinecap="round"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-black text-white">{progress_pct}%</span>
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-6">
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Volume Realizado</p>
                            <p className="text-2xl font-black text-white">
                                {total_sold_volume} <span className="text-slate-500 text-sm font-normal">/ {total_target_volume}</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Faturamento Real</p>
                            <p className="text-2xl font-black text-white">
                                {fmt.format(total_actual_revenue)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Margem Real Global</p>
                            <p className={cn("text-2xl font-black", (total_actual_margin_pct || 0) >= 20 ? "text-emerald-400" : (total_actual_margin_pct || 0) > 0 ? "text-amber-400" : "text-red-400")}>
                                {(total_actual_margin_pct || 0).toFixed(1)}%
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Dias Restantes</p>
                            <p className="text-2xl font-black text-white">{days_remaining}</p>
                        </div>
                    </div>
                </div>
            </div>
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
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    
    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {}
        catalogData.forEach((item: any) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    const periods: LunetaPeriod[] = useMemo(() => {
        if (!periodsData?.periods) return []
        return periodsData.periods.map((p: any) => ({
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
        (cycles as any[]).forEach((c: any) => {
            if (!opts.includes(c.period)) opts.unshift(c.period)
        })
        return [...new Set(opts)].sort()
    }, [cycles])

    const initializationRef = useRef<string | null>(null)

    useEffect(() => {
        if (goalLoading || periodsLoading || inventoryLoading) return
        
        const goalId = savedGoal?.goal?.id || 'none'
        const initKey = `${selectedPeriod}-${goalId}`

        if (initializationRef.current === initKey) return

        if (savedGoal?.products && savedGoal.products.length > 0) {
            const loaded: LunetaProduct[] = savedGoal.products.map((p: any) => {
                const inv = inventory.find((i: any) =>
                    (p.product_code && i.sku?.trim() === p.product_code?.trim() && i.sku !== "N/A") ||
                    i.product_name === p.product_name ||
                    i.material_id?.toString() === p.material_id?.toString()
                )
                const weeklyConfig: any[] = p.weekly_config || []
                return {
                    materialId: inv?.material_id?.toString() || p.material_id?.toString() || '',
                    name: p.product_name,
                    sku: p.product_code,
                    stock: inv?.quantity || 0,
                    cost: inv?.cost_price || 0,
                    taxCredit: taxCreditMap[p.product_code?.trim()] || 0,
                    targetVolume: p.target_volume,
                    weeklyPrices: periods.length > 0
                        ? periods.map((_, i) => weeklyConfig[i]?.price || 0)
                        : weeklyConfig.map((w: any) => w.price || 0)
                }
            })
            setProducts(loaded)
        } else {
            setProducts([])
        }
        setHasChanges(false)
        setInitialized(true)
        initializationRef.current = initKey
    }, [savedGoal, inventory, periods, goalLoading, periodsLoading, inventoryLoading, selectedPeriod])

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

    const handlePriceChange = (pIdx: number, wIdx: number, value: number) => {
        setProducts(prev => {
            const next = [...prev]
            const prices = [...next[pIdx].weeklyPrices]
            prices[wIdx] = Math.max(0, value)
            next[pIdx] = { ...next[pIdx], weeklyPrices: prices }
            return next
        })
        setHasChanges(true)
    }

    const handleRemoveProduct = (idx: number) => {
        setProducts(prev => prev.filter((_, i) => i !== idx))
        setHasChanges(true)
    }

    const handleAddProduct = (item: any, targetVolume: number) => {
        const variableCostsRate = 
            (financialConfigs.tax_percent + 
             financialConfigs.commission_percent + 
             financialConfigs.freight_percent + 
             financialConfigs.ads_percent) / 100

        const targetMargin = 0.20 
        const divisor = 1 - variableCostsRate - targetMargin
        const safeDivisor = divisor > 0 ? divisor : 1
        
        const costWithLogistics = item.cost_price + (financialConfigs.logistics_fixed_per_order || 0) + (financialConfigs.logistics_fixed_per_item || 0)
        const defaultPrice = Number((costWithLogistics / safeDivisor).toFixed(2))

        setProducts(prev => [...prev, {
            materialId: item.materialId?.toString() || item.material_id?.toString(),
            name: item.name || item.product_name,
            sku: item.sku || "N/A",
            stock: item.stock || item.quantity,
            cost: item.cost || item.cost_price,
            taxCredit: taxCreditMap[(item.sku || "").trim()] || 0,
            targetVolume,
            weeklyPrices: periods.map(() => defaultPrice)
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
                    weekly_config: periods.map((period, i) => ({
                        period: period.number,
                        volume: vols[i],
                        price: p.weeklyPrices[i] || 0
                    }))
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
        <div className="max-w-[1200px] mx-auto py-8 px-4 sm:px-6 md:px-8 space-y-6 animate-in fade-in duration-700">
            
            {/* ── Header ── */}
            <header className="flex flex-col lg:flex-row justify-between lg:items-end gap-6 mb-8">
                <div>
                    <div className="flex items-center gap-3 mb-3">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Metas de Vendas</h1>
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
                    {(cycles as any[]).length > 0 && (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="flex items-center gap-2 border border-slate-200 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-700 text-[13px] shadow-sm">
                                    <History className="w-4 h-4 text-slate-500" /> Histórico
                                </button>
                            </DialogTrigger>
                            <DialogContent className="w-full max-w-xl max-h-[80vh] overflow-y-auto">
                                <DialogHeader className="mb-4">
                                    <DialogTitle className="flex items-center gap-2">
                                        <TrendingUp className="h-5 w-5 text-blue-600" />
                                        Histórico de Metas
                                    </DialogTitle>
                                    <DialogDescription>
                                        Visualize todos os meses configurados.
                                    </DialogDescription>
                                </DialogHeader>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Período</TableHead>
                                            <TableHead className="text-right">Vol</TableHead>
                                            <TableHead className="text-right">Meta R$</TableHead>
                                            <TableHead className="text-right">Real R$</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {(cycles as any[]).map((cycle: any) => (
                                            <TableRow
                                                key={cycle.id}
                                                className={cn(
                                                    "cursor-pointer transition-colors hover:bg-slate-50",
                                                    cycle.period === selectedPeriod ? "bg-blue-50/50" : ""
                                                )}
                                                onClick={() => setSelectedPeriod(cycle.period)}
                                            >
                                                <TableCell className="font-semibold whitespace-nowrap text-slate-900">
                                                    {cycle.month_name} {cycle.year}
                                                </TableCell>
                                                <TableCell className="text-right font-medium text-slate-600">{cycle.target_items}</TableCell>
                                                <TableCell className="text-right font-medium text-slate-500">
                                                    {fmt.format(cycle.target_revenue)}
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-emerald-600">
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
                        className="flex items-center gap-2 border border-slate-200 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-700 text-[13px] shadow-sm disabled:opacity-50"
                    >
                        <Plus className="w-4 h-4 text-slate-500" /> Produto
                    </button>

                    {hasGoal && (
                        <>
                            <button 
                                onClick={() => handleSave("draft")} 
                                disabled={!hasChanges || isSaving}
                                className="flex items-center gap-2 border border-slate-200 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 transition-colors text-slate-700 text-[13px] shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Save className="w-4 h-4 text-slate-500" /> {isSaving ? "Salvando..." : "Salvar"}
                            </button>
                            <button 
                                onClick={() => handleSave("active")} 
                                disabled={isSaving || products.length === 0}
                                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 transition-colors text-[13px] shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <CheckCircle className="w-4 h-4" /> Confirmar
                            </button>
                        </>
                    )}
                </div>
            </header>

            {/* ── Loading ── */}
            {isLoading && (
                <div className="flex items-center justify-center h-48 border border-slate-200 rounded-2xl bg-slate-50 border-dashed">
                    <div className="text-center space-y-3 text-slate-500">
                        <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 animate-spin mx-auto" />
                        <p className="text-sm font-medium">Carregando dados...</p>
                    </div>
                </div>
            )}

            {/* ── Content ── */}
            {!isLoading && (
                <>
                    {!hasGoal && (
                        <div className="text-center py-24 border-2 border-slate-200 border-dashed rounded-2xl bg-slate-50">
                            <Target className="w-10 h-10 text-slate-400 mx-auto mb-4" />
                            <h3 className="text-slate-900 font-bold mb-2">Nenhuma meta definida</h3>
                            <p className="text-slate-500 text-sm mb-6 max-w-sm mx-auto">Comece adicionando produtos para projetar seu volume e preço ao longo das semanas.</p>
                            <button 
                                onClick={() => setAddDialogOpen(true)}
                                disabled={periods.length === 0}
                                className="px-4 py-2 bg-white border border-slate-200 shadow-sm rounded-lg text-sm text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 font-medium"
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
                            onPriceChange={handlePriceChange}
                            onRemoveProduct={handleRemoveProduct}
                            performanceData={performanceData}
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

            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Excluir Meta</AlertDialogTitle>
                        <AlertDialogDescription>
                            Tem certeza que deseja excluir toda a meta deste mês?
                            Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <button className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors text-sm font-medium" onClick={handleDelete}>
                            Excluir
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
