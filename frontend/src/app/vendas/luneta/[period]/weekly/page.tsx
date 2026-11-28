'use client'

import { useEffect, useMemo, useState, use } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Lock, LockOpen, Target, TrendingUp } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { GoalMarginSimulator } from "@/components/modules/sales/goals/GoalMarginSimulator"
import { useInventory } from "@/hooks/use-inventory"
import { useGoalByPeriod, saveGoal, useGoalPeriods } from "@/hooks/use-sales"
import { useQueryClient } from "@tanstack/react-query"
import { calcMarketplaceMargins } from "@/components/modules/sales/goals/LunetaTable"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { useProductProfileCatalog, type ProductProfileCatalogItem } from "@/hooks/use-product-profile"
import { resolveBilledWeightKg } from "@/lib/marketplace-rules"

interface PeriodResponse {
    number: number
    start: string
    end: string
}

interface WeekItem {
    number: number
    label: string
    start: Date
    end: Date
}

interface SavedProductResponse {
    product_code?: string
    product_name: string
    target_volume: number
    weekly_config?: Array<{
        price: number
    }>
}

// ... imports



interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
}

const distributeVolume = (volume: number, weekCount: number) => {
    if (weekCount <= 0) return []
    const base = Math.floor(volume / weekCount)
    const remainder = volume % weekCount
    return Array.from({ length: weekCount }).map((_, index) => {
        if (index === weekCount - 1) return base + remainder
        return base
    })
}

interface WeeklyGoalsPageProps {
    params: Promise<{
        period: string
    }>
}

export default function WeeklyGoalsPage({ params }: WeeklyGoalsPageProps) {
    const { period } = use(params)

    // Fetch periods from API instead of locally
    const { data: periodsData } = useGoalPeriods(period || "2026-01")
    const weeks: WeekItem[] = useMemo(() => {
        if (!periodsData?.periods) return []
        return (periodsData.periods as PeriodResponse[]).map((p) => ({
            number: p.number,
            label: `${p.start.slice(8, 10)}/${p.start.slice(5, 7)} - ${p.end.slice(8, 10)}/${p.end.slice(5, 7)}`,
            start: new Date(p.start),
            end: new Date(p.end)
        }))
    }, [periodsData])

    const currentWeekNumber = periodsData?.current_period || 0

    const router = useRouter()
    const queryClient = useQueryClient()

    const { data: inventoryItems, isLoading: inventoryLoading, error: inventoryError } = useInventory(500)
    const { data: savedGoalData, isLoading: goalLoading, error: goalError } = useGoalByPeriod(period)

    const [selectedMonth, setSelectedMonth] = useState(period || "")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [weeklyPrices, setWeeklyPrices] = useState<Record<string, number[]>>({})

    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()
    const { data: catalogData = [] } = useProductProfileCatalog('', true)

    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {};
        (catalogData as ProductProfileCatalogItem[]).forEach((item) => {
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

    const isLoading = inventoryLoading || goalLoading || configs.isLoading || marketplaceConfigs.isLoading || !catalogData.length

    // Transform inventory data to Product format
    const products: Product[] = useMemo(() => {
        if (!inventoryItems) return []
        return inventoryItems.map(item => ({
            id: item.material_id.toString(),
            name: item.product_name,
            sku: item.sku || "N/A",
            stock: item.quantity,
            cost: item.cost_price
        }))
    }, [inventoryItems])

    // Initialize weeklyPrices when products load
    useEffect(() => {
        if (products.length > 0 && Object.keys(weeklyPrices).length === 0) {
            const initialPrices = products.reduce<Record<string, number[]>>((acc, product) => {
                acc[product.id] = weeks.map(() => Number((product.cost * 1.5).toFixed(2)))
                return acc
            }, {})
            setWeeklyPrices(initialPrices)
        }
    }, [products, weeklyPrices, weeks])

    useEffect(() => {
        // Priority 1: API Data
        if (savedGoalData && savedGoalData.products && savedGoalData.products.length > 0 && products.length > 0) {
            const goals: Record<string, number> = {};
            const prices: Record<string, number[]> = {};

            (savedGoalData.products as SavedProductResponse[]).forEach((p) => {
                const prod = products.find(prod =>
                    (p.product_code && prod.sku?.trim() === p.product_code?.trim() && prod.sku !== "N/A") ||
                    prod.name === p.product_name
                )
                if (!prod) return
                const pid = prod.id
                goals[pid] = p.target_volume

                // Extract prices from weekly_config if available
                if (p.weekly_config && Array.isArray(p.weekly_config)) {
                    prices[pid] = p.weekly_config.map((w) => w.price)
                }
            })

            setMonthlyGoals(goals)
            if (Object.keys(prices).length > 0) {
                setWeeklyPrices(prices)
            }
            return
        }

        // Priority 2: LocalStorage
        const raw = localStorage.getItem(`salesGoals_${period}`)
        if (!raw) return
        try {
            const parsed = JSON.parse(raw) as { selectedMonth?: string; monthlyGoals?: Record<string, number>; weeklyPrices?: Record<string, number[]> }
            // The monthly page saves using selectedMonth key which might differ from the URL period 
            // but the URL in the weekly page is already pushed with the selectedMonth as the period.
            // So the key should be `salesGoals_${period}` and it is correct.
            if (parsed.selectedMonth) setSelectedMonth(parsed.selectedMonth)
            if (parsed.monthlyGoals) setMonthlyGoals(parsed.monthlyGoals)
            if (parsed.weeklyPrices) setWeeklyPrices(parsed.weeklyPrices)
        } catch (err) {
            console.error("Weekly Loading - LocalStorage error:", err)
            return
        }
    }, [savedGoalData, period, products])


    const weeklyVolumes = useMemo(() => {
        return products.reduce<Record<string, number[]>>((acc, product) => {
            const volume = monthlyGoals[product.id] || 0
            acc[product.id] = distributeVolume(volume, weeks.length)
            return acc
        }, {})
    }, [monthlyGoals, products, weeks.length])

    const activeProducts = products.filter((product) => (monthlyGoals[product.id] || 0) > 0)

    const handleWeeklyPriceChange = (productId: string, weekIndex: number, value: number) => {
        setWeeklyPrices(prev => {
            const next = { ...prev }
            const prices = [...(next[productId] || [])]
            prices[weekIndex] = value
            next[productId] = prices
            return next
        })
    }

    interface SimulationState {
        productId: string
        productName: string
        sku: string
        cost: number
        taxCredit: number
        currentMargin: number
        weekNumber: number
        weekIndex: number
        volumeGoal: number
        currentPrice: number
    }

    // --- Simulator State ---
    const [simulatorOpen, setSimulatorOpen] = useState(false)
    const [activeSimulation, setActiveSimulation] = useState<SimulationState | null>(null)

    const openSimulator = (product: Product, weekIndex: number, currentPrice: number, volume: number) => {
        const taxCredit = taxCreditMap[product.sku?.trim()] || 0
        const billedWeight = billedWeightMap[product.sku?.trim()] ?? null
        const margins = calcMarketplaceMargins(currentPrice, product.cost, taxCredit, configs, marketplaceConfigs || {}, billedWeight)
        const currentMargin = Number((margins.find(m => m.id === 'mgl')?.marginPct ?? 20).toFixed(1))

        setActiveSimulation({
            productId: product.id,
            productName: product.name,
            sku: product.id,
            cost: product.cost,
            taxCredit,
            currentMargin,
            weekNumber: weeks[weekIndex].number,
            weekIndex,
            volumeGoal: volume,
            currentPrice
        })
        setSimulatorOpen(true)
    }

    const handleSimulatorSave = (newPrice: number) => {
        if (!activeSimulation) return
        handleWeeklyPriceChange(activeSimulation.productId, activeSimulation.weekIndex, newPrice)
    }

    const [isSaving, setIsSaving] = useState(false)

    const handleSaveWeeklyGoals = async () => {
        setIsSaving(true)
        try {
            // Prepare payload with weekly config
            const activeProducts = products.filter(p => (monthlyGoals[p.id] || 0) > 0)
            const productsPayload = activeProducts.map(p => {
                const volume = monthlyGoals[p.id] || 0
                const prices = weeklyPrices[p.id] || []
                const base = Math.floor(volume / weeks.length)
                const remainder = volume % weeks.length

                const weeklyConfig = weeks.map((period, i: number) => {
                    const price = prices[i] || 0
                    const taxCredit = taxCreditMap[p.sku?.trim()] || 0
                    const billedWeight = billedWeightMap[p.sku?.trim()] ?? null
                    const margins = calcMarketplaceMargins(price, p.cost, taxCredit, configs, marketplaceConfigs || {}, billedWeight)
                    const siteMargin = margins.find(m => m.id === 'mgl')?.marginPct ?? 20

                    return {
                        period: period.number,
                        volume: i === weeks.length - 1 ? base + remainder : base,
                        price: price,
                        target_margin: Number(siteMargin.toFixed(1))
                    }
                })

                return {
                    material_id: parseInt(p.id),
                    product_code: p.sku,
                    product_name: p.name,
                    target_volume: volume,
                    weekly_config: weeklyConfig
                }
            })

            // Save to DB as draft (Overview will confirm as active)
            await saveGoal(period, productsPayload, "draft")

            // Invalidate cache
            await queryClient.invalidateQueries({ queryKey: ['goal'] })

            // Construct payload for localStorage
            const payload = {
                selectedMonth,
                monthlyGoals,
                weeklyPrices
            }
            localStorage.setItem(`salesGoals_${period}`, JSON.stringify(payload))
            router.push(`/vendas/luneta/${period}/overview`)
        } catch (error) {
            console.error("Failed to save weekly draft", error)
            router.push(`/vendas/luneta/${period}/overview`)
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-48 md:h-96">
                <div className="text-center space-y-3">
                    <Spinner size="lg" className="mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando produtos...</p>
                </div>
            </div>
        )
    }

    if (inventoryError || goalError) {
        return (
            <div className="flex items-center justify-center h-48 md:h-96">
                <Card className="border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 max-w-md shadow-xs">
                    <CardContent className="p-6 text-center space-y-3">
                        <p className="text-rose-700 dark:text-rose-300 font-medium">Erro ao carregar dados</p>
                        <Button variant="outline" size="sm" onClick={() => router.push("/vendas/luneta")}>
                            Voltar para Lista
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    if (activeProducts.length === 0) {
        return (
            <div className="max-w-3xl mx-auto py-10 px-4">
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                    <EmptyState
                        icon={<Target />}
                        title="Nenhuma meta mensal encontrada"
                        description="Para definir o preço por período, primeiro configure a meta mensal."
                        action={
                            <Button size="sm" onClick={() => router.push(`/vendas/luneta/${period}`)}>
                                Voltar para Meta Mensal
                            </Button>
                        }
                    />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4 max-w-7xl mx-auto py-4 px-3 md:space-y-6 md:py-6 md:px-4 pb-[env(safe-area-inset-bottom)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                            <Target className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">Meta Semanal</h1>
                            <p className="text-sm text-muted-foreground">Defina apenas o preco da semana atual.</p>
                        </div>
                    </div>
                </div>
                <div data-slot="page-actions" className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="h-7 px-3 text-xs">
                        <Calendar className="h-3.5 w-3.5 mr-1" />
                        {selectedMonth.replace('-', '/')} • {weeks.length} semanas
                    </Badge>
                    <Badge className="h-7 px-3 text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        Semana atual: {currentWeekNumber}
                    </Badge>
                    <Button variant="outline" size="sm" onClick={() => router.push(`/vendas/luneta/${selectedMonth}`)} className="">
                        Ajustar meta mensal
                    </Button>
                </div>
            </div>

            <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        Meta Semanal (períodos)
                    </CardTitle>
                    <CardDescription>
                        O volume já está definido por período. Você edita apenas o preço do período atual.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-zinc-50/50 dark:bg-zinc-900/30 border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-transparent">
                                    <TableHead className="w-[26%] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Produto</TableHead>
                                    {weeks.map((week) => (
                                        <TableHead key={week.number} className="text-center min-w-[160px] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                            <div className="flex flex-col items-center">
                                                <span className="text-xs font-semibold text-foreground">Período {week.number}</span>
                                                <span className="text-[10px] text-muted-foreground font-mono">{week.label}</span>
                                                {week.number === currentWeekNumber && (
                                                    <Badge variant="indigo" size="xs" className="mt-1">
                                                        Atual
                                                    </Badge>
                                                )}
                                            </div>
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {activeProducts.map((product) => (
                                    <TableRow key={product.id}>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-foreground">{product.name}</span>
                                                <span className="text-xs text-muted-foreground font-mono">SKU {product.sku}</span>
                                            </div>
                                        </TableCell>
                                        {weeks.map((week, index: number) => {
                                            const isCurrent = week.number === currentWeekNumber
                                            const isLocked = !isCurrent
                                            const weeklyQty = weeklyVolumes[product.id]?.[index] ?? 0
                                            const price = weeklyPrices[product.id]?.[index] ?? 0

                                            return (
                                                <TableCell key={`${product.id}-${week.number}`} className="text-center">
                                                    <div
                                                        className={cn(
                                                            "rounded-xl border p-3 space-y-2 transition-all duration-200",
                                                            isLocked
                                                                ? "bg-zinc-50/60 dark:bg-zinc-900/40 border-zinc-200/80 dark:border-zinc-800/80"
                                                                : "bg-white dark:bg-[#18181b] border-indigo-500/30 hover:border-indigo-500/60 cursor-pointer shadow-2xs"
                                                        )}
                                                        onClick={() => !isLocked && openSimulator(product, index, price, weeklyQty)}
                                                    >
                                                        <div className="flex items-center justify-center gap-1 text-xs font-mono text-muted-foreground">
                                                            {isLocked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3 text-indigo-500" />}
                                                            <span>{weeklyQty} un</span>
                                                        </div>
                                                        <div className={cn(
                                                            "h-8 flex items-center justify-center font-mono font-semibold tabular-nums text-base rounded-md",
                                                            isLocked
                                                                ? "text-muted-foreground/60"
                                                                : "text-indigo-700 dark:text-indigo-300 bg-indigo-500/10"
                                                        )}>
                                                            R$ {price.toFixed(2)}
                                                        </div>
                                                        <div className="text-[10px] text-muted-foreground">
                                                            {isLocked ? "Bloqueado" : "Clique para simular"}
                                                        </div>
                                                    </div>
                                                </TableCell>
                                            )
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mt-6">
                        <p className="text-xs text-muted-foreground">
                            Apenas o período atual (Período {currentWeekNumber}) permite editar preço. Períodos passados ou futuros ficam bloqueados.
                        </p>
                        <Button size="sm" onClick={handleSaveWeeklyGoals} disabled={isSaving} className="h-8 text-xs">
                            {isSaving ? "Salvando..." : "Finalizar e Ver Resumo"}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {activeSimulation && (
                <GoalMarginSimulator
                    isOpen={simulatorOpen}
                    onOpenChange={setSimulatorOpen}
                    productName={activeSimulation.productName}
                    sku={activeSimulation.sku}
                    weekNumber={activeSimulation.weekNumber}
                    volumeGoal={activeSimulation.volumeGoal}
                    currentMargin={activeSimulation.currentMargin}
                    cost={activeSimulation.cost}
                    taxCredit={activeSimulation.taxCredit}
                    initialPrice={activeSimulation.currentPrice}
                    initialInputType="price"
                    initialMarketplaceId="GERAL"
                    onSave={(_, newPrice) => {
                        if (typeof newPrice === 'number' && Number.isFinite(newPrice) && newPrice > 0) {
                            handleSimulatorSave(newPrice)
                        }
                    }}
                />
            )}
        </div>
    )
}
