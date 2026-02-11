'use client'

import { useEffect, useMemo, useState, use } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Lock, LockOpen, Target, TrendingUp } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { GoalPriceSimulator } from "@/components/modules/sales/goals/GoalPriceSimulator"
import { useInventory } from "@/hooks/use-inventory"
import { useGoalByPeriod, saveGoal } from "@/hooks/use-sales"

interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
}

import { getPeriodsForMonth, getCurrentPeriod } from "@/lib/date-utils"

// ... imports

// Remove hardcoded weeks constant
// const weeks = [...] 

// ...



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
    const weeks = useMemo(() => getPeriodsForMonth(period || "2026-01"), [period])
    const currentWeekNumber = getCurrentPeriod()
    const router = useRouter()
    
    const { data: inventoryItems, isLoading: inventoryLoading, error: inventoryError } = useInventory(500)
    const { data: savedGoalData, isLoading: goalLoading, error: goalError } = useGoalByPeriod(period)

    const [selectedMonth, setSelectedMonth] = useState(period || "")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [weeklyPrices, setWeeklyPrices] = useState<Record<string, number[]>>({})

    const isLoading = inventoryLoading || goalLoading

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
    }, [products, weeklyPrices])

    useEffect(() => {
        // Priority 1: API Data
        if (savedGoalData && savedGoalData.products && savedGoalData.products.length > 0) {
            const goals: Record<string, number> = {}
            const prices: Record<string, number[]> = {}
            
            savedGoalData.products.forEach((p: any) => {
                const pid = p.material_id.toString()
                goals[pid] = p.target_volume
                
                // Extract prices from weekly_config if available
                if (p.weekly_config && Array.isArray(p.weekly_config)) {
                    prices[pid] = p.weekly_config.map((w: any) => w.price)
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
            if (parsed.selectedMonth) setSelectedMonth(parsed.selectedMonth)
            if (parsed.monthlyGoals) setMonthlyGoals(parsed.monthlyGoals)
            if (parsed.weeklyPrices) setWeeklyPrices(parsed.weeklyPrices)
        } catch {
            return
        }
    }, [savedGoalData, period])

    const weeklyVolumes = useMemo(() => {
        return products.reduce<Record<string, number[]>>((acc, product) => {
            const volume = monthlyGoals[product.id] || 0
            acc[product.id] = distributeVolume(volume, weeks.length)
            return acc
        }, {})
    }, [monthlyGoals, products])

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

    // --- Simulator State ---
    const [simulatorOpen, setSimulatorOpen] = useState(false)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [activeSimulation, setActiveSimulation] = useState<any | null>(null)

    const openSimulator = (product: Product, weekIndex: number, currentPrice: number, volume: number) => {
        setActiveSimulation({
            productId: product.id,
            productName: product.name,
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
                
                const weeklyConfig = weeks.map((_, i) => ({
                    week: i + 1,
                    volume: i === weeks.length - 1 ? base + remainder : base,
                    price: prices[i] || 0
                }))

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

            // Construct payload for localStorage
            const payload = {
                selectedMonth,
                monthlyGoals,
                weeklyPrices
            }
            localStorage.setItem(`salesGoals_${period}`, JSON.stringify(payload))
            router.push(`/sales/goals/${period}/overview`)
        } catch (error) {
            console.error("Failed to save weekly draft", error)
            router.push(`/sales/goals/${period}/overview`)
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="text-center space-y-3">
                    <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando produtos...</p>
                </div>
            </div>
        )
    }

    if (inventoryError || goalError) {
        return (
            <div className="flex items-center justify-center h-96">
                <Card className="border-red-200 bg-red-50 max-w-md">
                    <CardContent className="p-6 text-center space-y-3">
                        <p className="text-red-600 font-medium">Erro ao carregar dados</p>
                        <Button variant="outline" size="sm" onClick={() => router.push("/sales/goals")}>
                            Voltar para Lista
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    if (activeProducts.length === 0) {
        return (
            <div className="max-w-3xl mx-auto py-10 px-4 space-y-4">
                <Card className="border border-dashed border-slate-300">
                    <CardHeader>
                        <CardTitle>Nenhuma meta mensal encontrada</CardTitle>
                        <CardDescription>
                            Para definir o preco por periodo, primeiro configure a meta mensal.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={() => router.push(`/sales/goals/${period}`)}>
                            Voltar para Meta Mensal
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="space-y-6 max-w-[1400px] mx-auto py-6 px-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                            <Target className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Meta Semanal</h1>
                            <p className="text-muted-foreground">Defina apenas o preco da semana atual.</p>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-7 px-3 text-xs">
                        <Calendar className="h-3.5 w-3.5 mr-1" />
                        {selectedMonth.replace('-', '/')} • {weeks.length} semanas
                    </Badge>
                    <Badge className="h-7 px-3 text-xs bg-emerald-500/10 text-emerald-700 border border-emerald-200">
                        Semana atual: {currentWeekNumber}
                    </Badge>
                    <Button variant="outline" size="sm" onClick={() => router.push(`/sales/goals/${selectedMonth}`)}>
                        Ajustar meta mensal
                    </Button>
                </div>
            </div>

            <Card className="border border-slate-200">
                <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4" />
                        Meta Semanal (periodos)
                    </CardTitle>
                    <CardDescription>
                        O volume ja esta definido por semana. Voce edita apenas o preco da semana atual.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50">
                                    <TableHead className="w-[26%]">Produto</TableHead>
                                    {weeks.map((week) => (
                                        <TableHead key={week.number} className="text-center min-w-[160px]">
                                            <div className="flex flex-col items-center">
                                                <span className="text-sm font-semibold">Semana {week.number}</span>
                                                <span className="text-[10px] text-muted-foreground">{week.label}</span>
                                                {week.number === currentWeekNumber && (
                                                    <Badge className="mt-1 text-[10px] bg-blue-500/10 text-blue-700 border border-blue-200">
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
                                                <span className="font-semibold text-slate-900">{product.name}</span>
                                                <span className="text-xs text-muted-foreground">SKU {product.sku}</span>
                                            </div>
                                        </TableCell>
                                        {weeks.map((week, index) => {
                                            const isCurrent = week.number === currentWeekNumber
                                            const isLocked = !isCurrent
                                            const weeklyQty = weeklyVolumes[product.id]?.[index] ?? 0
                                            const price = weeklyPrices[product.id]?.[index] ?? 0

                                            return (
                                                <TableCell key={`${product.id}-${week.number}`} className="text-center">
                                                    <div
                                                        className={cn(
                                                            "rounded-lg border p-3 space-y-2 transition-all duration-200",
                                                            isLocked
                                                                ? "bg-slate-50 border-slate-200"
                                                                : "bg-white border-blue-200 hover:border-blue-300 hover:shadow-sm cursor-pointer"
                                                        )}
                                                        onClick={() => !isLocked && openSimulator(product, index, price, weeklyQty)}
                                                    >
                                                        <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                                                            {isLocked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                                                            <span>{weeklyQty} un</span>
                                                        </div>
                                                        <div className={cn(
                                                            "h-8 flex items-center justify-center font-bold text-lg rounded-md",
                                                            isLocked
                                                                ? "text-slate-400"
                                                                : "text-slate-900 bg-blue-50/50"
                                                        )}>
                                                            R$ {price.toFixed(2)}
                                                        </div>
                                                        <div className="text-[10px] text-muted-foreground">
                                                            {isLocked ? "Bloqueado" : "Clique para Simular"}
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
                            Apenas a semana atual (Semana {currentWeekNumber}) permite editar preco. Semanas passadas ou futuras ficam bloqueadas.
                        </p>
                        <Button size="sm" onClick={handleSaveWeeklyGoals} disabled={isSaving}>
                            {isSaving ? "Salvando..." : "Finalizar e Ver Resumo"}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {activeSimulation && (
                <GoalPriceSimulator
                    isOpen={simulatorOpen}
                    onOpenChange={setSimulatorOpen}
                    productName={activeSimulation.productName}
                    weekNumber={activeSimulation.weekNumber}
                    volumeGoal={activeSimulation.volumeGoal}
                    currentPrice={activeSimulation.currentPrice}
                    onSave={handleSimulatorSave}
                />
            )}
        </div>
    )
}
