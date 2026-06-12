'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from "react"
import {
    Calendar, Plus, Target, TrendingUp,
    Save, CheckCircle, Trash2, List, Check, ChevronDown
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Table, TableBody, TableCell, TableHead,
    TableHeader, TableRow
} from "@/components/ui/table"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Progress } from "@/components/ui/progress"
import {
    Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet"
import { useQueryClient, useMutation } from "@tanstack/react-query"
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
   MONTH PICKER — Inline dropdown (no portal)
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
    }

    return (
        <div ref={ref} className="relative">
            <button
                onClick={() => setOpen(o => !o)}
                className="flex h-9 w-44 items-center gap-2 rounded-md border border-input bg-white px-3 text-sm shadow-xs transition-colors hover:bg-slate-50"
            >
                <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="flex-1 text-left truncate">{formatLabel(value)}</span>
                <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform", open && "rotate-180")} />
            </button>

            {open && (
                <div className="absolute left-0 top-full z-50 mt-1 w-44 rounded-md border bg-popover p-1 shadow-md animate-in fade-in-0 zoom-in-95">
                    <div className="max-h-[280px] overflow-y-auto scrollbar-thin">
                        {options.map(m => (
                            <button
                                key={m}
                                onClick={() => { onChange(m); setOpen(false) }}
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm cursor-default transition-colors",
                                    m === value
                                        ? "bg-accent text-accent-foreground font-medium"
                                        : "hover:bg-accent/50"
                                )}
                            >
                                <Check className={cn("h-3.5 w-3.5 shrink-0", m === value ? "opacity-100" : "opacity-0")} />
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
   COMMAND CENTER — Compact progress for active month
   ═══════════════════════════════════════════════════════ */

function CommandCenter({ period }: { period: string }) {
    const { data: progressData, isLoading } = useGoalProgress(period)

    if (isLoading) return <div className="h-24 animate-pulse bg-slate-100 rounded-2xl" />
    if (!progressData || progressData.goal_status === "none") return null

    const {
        total_target_volume, total_sold_volume, total_target_revenue,
        total_actual_revenue, total_actual_margin_pct, progress_pct, days_remaining
    } = progressData

    const isSuccess = progress_pct >= 100

    return (
        <Card className="bg-slate-900 text-white border-none shadow-xl overflow-hidden relative">
            <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl -mr-8 -mt-8" />
            <CardContent className="p-6 relative z-10">
                <div className="flex flex-col md:flex-row items-center gap-6">
                    {/* Gauge */}
                    <div className="relative w-24 h-24 flex-shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full transform -rotate-90">
                            <circle cx="48" cy="48" r="40" fill="none" stroke="currentColor" strokeWidth="8" className="text-slate-800" />
                            <circle
                                cx="48" cy="48" r="40" fill="none" stroke="currentColor" strokeWidth="8"
                                className={isSuccess ? "text-emerald-500" : "text-blue-500"}
                                strokeDasharray="251"
                                strokeDashoffset={251 - (251 * Math.min(progress_pct, 100)) / 100}
                                strokeLinecap="round"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-xl font-black">{progress_pct}%</span>
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="flex-1 grid grid-cols-2 md:grid-cols-5 gap-4">
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Volume</p>
                            <p className="text-lg font-black mt-0.5">
                                {total_sold_volume} <span className="text-slate-500 text-sm font-normal">/ {total_target_volume}</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Faturamento Real</p>
                            <p className="text-lg font-black mt-0.5">
                                {fmt.format(total_actual_revenue)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Margem Real</p>
                            <p className="text-lg font-black mt-0.5">
                                {(total_actual_margin_pct || 0).toFixed(1)}%
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dias Restantes</p>
                            <p className="text-lg font-black mt-0.5">{days_remaining}</p>
                        </div>
                        <div className="col-span-2 md:col-span-1">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Progresso</p>
                            <div className="mt-2">
                                <Progress
                                    value={Math.min(progress_pct, 100)}
                                    className="h-2 bg-slate-800"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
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
    const { data: progressData } = useGoalProgress(selectedPeriod)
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

    // Month selector options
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

    // Load saved goal into local state
    const initializationRef = useRef<string | null>(null)

    useEffect(() => {
        // Wait for all data to be ready
        if (goalLoading || periodsLoading || inventoryLoading) return
        
        const goalId = savedGoal?.goal?.id || 'none'
        const initKey = `${selectedPeriod}-${goalId}`

        // Prevent infinite loop by checking if we already initialized for this period and goal state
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

    // Keep products' taxCredit synced with taxCreditMap when it loads
    useEffect(() => {
        if (Object.keys(taxCreditMap).length === 0) return
        setProducts(prev => prev.map(p => ({
            ...p,
            taxCredit: taxCreditMap[p.sku?.trim()] || 0
        })))
    }, [taxCreditMap])

    // Computed


    // Handlers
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

        const targetMargin = 0.20 // 20%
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


    const periodDisplay = useMemo(() => {
        const [y, m] = selectedPeriod.split('-')
        return new Date(parseInt(y), parseInt(m) - 1)
            .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    }, [selectedPeriod])

    return (
        <div className="max-w-[1600px] mx-auto py-6 px-4 space-y-6">
            {/* ── Header ── */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="h-12 w-12 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20 text-white">
                        <Target className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Meta de Vendas</h1>
                        <p className="text-muted-foreground mt-0.5 capitalize">{periodDisplay}</p>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <MonthPicker
                        value={selectedPeriod}
                        options={monthOptions}
                        onChange={setSelectedPeriod}
                    />

                    {(cycles as any[]).length > 0 && (
                        <Sheet>
                            <SheetTrigger asChild>
                                <Button variant="outline" size="sm" className="bg-slate-50">
                                    <List className="h-4 w-4 mr-2" /> Histórico
                                </Button>
                            </SheetTrigger>
                            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
                                <SheetHeader className="mb-6">
                                    <SheetTitle className="flex items-center gap-2">
                                        <TrendingUp className="h-5 w-5 text-blue-600" />
                                        Histórico de Metas
                                    </SheetTitle>
                                    <SheetDescription>
                                        Visualize e alterne entre todos os meses configurados.
                                    </SheetDescription>
                                </SheetHeader>
                                <Table>
                                    <TableHeader>
                                        <TableRow className="bg-slate-50">
                                            <TableHead>Período</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">Meta Itens</TableHead>
                                            <TableHead className="text-right">Meta R$</TableHead>
                                            <TableHead className="text-right">Real R$</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {(cycles as any[]).map((cycle: any) => (
                                            <TableRow
                                                key={cycle.id}
                                                className={cn(
                                                    "cursor-pointer hover:bg-slate-50 transition-colors",
                                                    cycle.period === selectedPeriod && "bg-blue-50/50"
                                                )}
                                                onClick={() => setSelectedPeriod(cycle.period)}
                                            >
                                                <TableCell className="font-semibold whitespace-nowrap">
                                                    {cycle.month_name} {cycle.year}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className={cn(
                                                        "text-[10px] font-bold uppercase",
                                                        cycle.status === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                                                        cycle.status === "draft" ? "bg-amber-50 text-amber-700 border-amber-200" :
                                                        "bg-slate-50 text-slate-500 border-slate-200"
                                                    )}>
                                                        {cycle.status === "active" ? "Ativa" : cycle.status === "draft" ? "Rascunho" : cycle.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right font-medium">{cycle.target_items} un</TableCell>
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
                            </SheetContent>
                        </Sheet>
                    )}

                    <Button variant="outline" size="sm" onClick={() => setAddDialogOpen(true)} disabled={isLoading || periods.length === 0}>
                        <Plus className="h-4 w-4 mr-1" /> Produto
                    </Button>

                    {hasGoal && (
                        <>
                            <Button variant="outline" size="sm" onClick={() => handleSave("draft")} disabled={!hasChanges || isSaving}>
                                <Save className="h-4 w-4 mr-1" />
                                {isSaving ? "Salvando..." : "Salvar"}
                            </Button>
                            <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => handleSave("active")} disabled={isSaving || products.length === 0}>
                                <CheckCircle className="h-4 w-4 mr-1" /> Confirmar
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => setDeleteDialogOpen(true)}>
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </>
                    )}

                    {goalStatus !== "none" && (
                        <Badge variant="outline" className={cn(
                            "text-[10px] font-bold uppercase",
                            goalStatus === "active" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                            goalStatus === "draft" ? "bg-amber-50 text-amber-700 border-amber-200" :
                            "bg-slate-50 text-slate-500"
                        )}>
                            {goalStatus === "active" ? "Ativa" : goalStatus === "draft" ? "Rascunho" : goalStatus}
                        </Badge>
                    )}
                </div>
            </div>

            {/* ── Loading ── */}
            {isLoading && (
                <div className="flex items-center justify-center h-48">
                    <div className="text-center space-y-3">
                        <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 animate-spin mx-auto" />
                        <p className="text-muted-foreground text-sm">Carregando dados...</p>
                    </div>
                </div>
            )}

            {/* ── Content ── */}
            {!isLoading && (
                <>
                    {/* Command Center (Progress) */}
                    <CommandCenter period={selectedPeriod} />

                    {/* Empty State */}
                    {!hasGoal && (
                        <Card className="border-dashed border-2 border-slate-200">
                            <CardContent className="py-16 flex flex-col items-center text-center">
                                <div className="h-16 w-16 rounded-2xl bg-blue-50 flex items-center justify-center mb-4">
                                    <Target className="h-8 w-8 text-blue-500" />
                                </div>
                                <h3 className="text-lg font-bold text-slate-900 mb-1">Nenhuma meta para este mês</h3>
                                <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                                    Comece adicionando produtos e definindo o volume e preço por período.
                                </p>
                                <Button onClick={() => setAddDialogOpen(true)} disabled={periods.length === 0}>
                                    <Plus className="h-4 w-4 mr-2" /> Adicionar Primeiro Produto
                                </Button>
                            </CardContent>
                        </Card>
                    )}

                    {/* Luneta Table */}
                    {hasGoal && (
                        <>


                            <LunetaTable
                                products={products}
                                periods={periods}
                                currentPeriodNumber={currentPeriodNumber}
                                onVolumeChange={handleVolumeChange}
                                onPriceChange={handlePriceChange}
                                onRemoveProduct={handleRemoveProduct}
                                performanceData={performanceData}
                            />
                        </>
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
                            Tem certeza que deseja excluir a meta de <strong>{periodDisplay}</strong>?
                            Esta ação não pode ser desfeita.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <Button variant="destructive" onClick={handleDelete}>Excluir</Button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
