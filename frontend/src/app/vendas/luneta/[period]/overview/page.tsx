'use client'

import { use, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, CheckCircle, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { useInventory } from "@/hooks/use-inventory"
import { saveGoal, useGoalByPeriod, useGoalPeriods } from "@/hooks/use-sales"

interface OverviewPageProps {
    params: Promise<{
        period: string
    }>
}

interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
}

export default function OverviewPage({ params }: OverviewPageProps) {
    const { period } = use(params)
    const { data: periodsData } = useGoalPeriods(period || "2026-01")
    const weeks = useMemo(() => {
        if (!periodsData?.periods) return []
        return periodsData.periods.map((p: any) => ({
            number: p.number,
            label: `${p.start.slice(8, 10)}/${p.start.slice(5, 7)} - ${p.end.slice(8, 10)}/${p.end.slice(5, 7)}`,
            start: new Date(p.start),
            end: new Date(p.end)
        }))
    }, [periodsData])
    const weekCount = weeks.length || 4
    const router = useRouter()
    const { data: inventoryItems, isLoading: inventoryLoading } = useInventory(500)
    const { data: savedGoalData, isLoading: goalLoading } = useGoalByPeriod(period)

    const [selectedMonth, setSelectedMonth] = useState(period || "")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [weeklyPrices, setWeeklyPrices] = useState<Record<string, number[]>>({})
    const [isSaving, setIsSaving] = useState(false)

    // Transform inventory data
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

    // Load Data - Hybrid Logic
    useEffect(() => {
        // Priority 1: API Data
        if (savedGoalData && savedGoalData.products && savedGoalData.products.length > 0) {
            const goals: Record<string, number> = {}
            const prices: Record<string, number[]> = {}

            savedGoalData.products.forEach((p: any) => {
                const prod = products.find(prod =>
                    (p.product_code && prod.sku?.trim() === p.product_code?.trim() && prod.sku !== "N/A") ||
                    prod.name === p.product_name
                )
                if (!prod) return

                const pid = prod.id
                goals[pid] = p.target_volume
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
            const parsed = JSON.parse(raw)
            if (parsed.selectedMonth) setSelectedMonth(parsed.selectedMonth)
            if (parsed.monthlyGoals) setMonthlyGoals(parsed.monthlyGoals)
            if (parsed.weeklyPrices) setWeeklyPrices(parsed.weeklyPrices)
        } catch {
            // ignore
        }
    }, [savedGoalData, period, products])

    const isLoading = inventoryLoading || goalLoading

    // Calculations
    const activeProducts = products.filter(p => (monthlyGoals[p.id] || 0) > 0)
    const totalVolume = Object.values(monthlyGoals).reduce((a, b) => a + b, 0)

    const totalRevenue = useMemo(() => {
        return activeProducts.reduce((acc, product) => {
            const volume = monthlyGoals[product.id] || 0
            const prices = weeklyPrices[product.id] || []
            const base = Math.floor(volume / weekCount)
            const remainder = volume % weekCount

            let productRevenue = 0
            for (let i = 0; i < weekCount; i++) {
                const qty = i === weekCount - 1 ? base + remainder : base
                const price = prices[i] || 0
                productRevenue += qty * price
            }
            return acc + productRevenue
        }, 0)
    }, [activeProducts, monthlyGoals, weeklyPrices, weekCount])

    const handleConfirm = async () => {
        setIsSaving(true)
        try {
            const productsPayload = activeProducts.map(p => {
                const volume = monthlyGoals[p.id] || 0
                const prices = weeklyPrices[p.id] || []

                const base = Math.floor(volume / weekCount)
                const remainder = volume % weekCount

                const weeklyConfig = []
                for (let i = 0; i < weekCount; i++) {
                    const periodNum = weeks[i] ? weeks[i].number : i + 1
                    weeklyConfig.push({
                        period: periodNum,
                        volume: i === weekCount - 1 ? base + remainder : base,
                        price: prices[i] || 0
                    })
                }

                return {
                    material_id: parseInt(p.id),
                    product_code: p.sku,
                    product_name: p.name,
                    target_volume: volume,
                    weekly_config: weeklyConfig
                }
            })

            await saveGoal(period, productsPayload, "active")
            localStorage.removeItem(`salesGoals_${period}`)
            router.push("/vendas/luneta")
        } catch (error) {
            console.error("Failed to save goal", error)
            alert("Erro ao salvar meta. Tente novamente.")
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-48 md:h-96">
                <div className="text-center space-y-3">
                    <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando resumo...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4 max-w-[1400px] mx-auto py-4 px-3 md:space-y-6 md:py-8 md:px-6 pb-[env(safe-area-inset-bottom)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        Resumo da Estratégia <CheckCircle className="h-6 w-6 text-emerald-500" />
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Consolidação das metas para <strong>{selectedMonth}</strong>.
                    </p>
                </div>
                <div data-slot="page-actions" className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <Button variant="outline" size="action" disabled={isSaving} onClick={() => router.push(`/vendas/luneta/${period}/weekly`)} className="w-full sm:w-auto shadow-2xs">
                        <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                        Voltar e Editar
                    </Button>
                    <Button
                        size="action"
                        className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 font-semibold shadow-2xs text-white"
                        onClick={handleConfirm}
                        disabled={isSaving}
                    >
                        {isSaving ? "Salvando..." : "Confirmar Meta"}
                    </Button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="bg-primary text-primary-foreground border-none shadow-lg">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-primary-foreground/70 uppercase tracking-wider">
                            Faturamento Projetado
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-primary-foreground">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue)}
                        </div>
                        <p className="text-xs text-primary-foreground/80 mt-1 flex items-center">
                            <TrendingUp className="h-3 w-3 mr-1" />
                            Baseado nos preços semanais
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                            Volume Total
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-foreground">
                            {totalVolume} <span className="text-lg font-normal text-muted-foreground">uni.</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Meta de vendas total
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                            Ticket Médio Projetado
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-foreground">
                            {totalVolume > 0
                                ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue / totalVolume)
                                : 'R$ 0,00'}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Média ponderada
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Breakdown Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Detalhamento por Produto</CardTitle>
                    <CardDescription>Confira as metas individuais antes de finalizar.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-muted/40">
                                <TableHead>Produto</TableHead>
                                <TableHead>SKU</TableHead>
                                <TableHead className="text-right">Volume (un)</TableHead>
                                <TableHead className="text-right">Fat. Projetado</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {activeProducts.map((product) => {
                                const volume = monthlyGoals[product.id] || 0
                                const prices = weeklyPrices[product.id] || []
                                const base = Math.floor(volume / weekCount)
                                const remainder = volume % weekCount
                                let revenue = 0
                                for (let i = 0; i < weekCount; i++) {
                                    const qty = i === weekCount - 1 ? base + remainder : base
                                    const price = prices[i] || 0
                                    revenue += qty * price
                                }

                                return (
                                    <TableRow key={product.id}>
                                        <TableCell className="font-medium">{product.name}</TableCell>
                                        <TableCell className="text-muted-foreground">{product.sku}</TableCell>
                                        <TableCell className="text-right font-bold">{volume}</TableCell>
                                        <TableCell className="text-right text-emerald-600 font-bold">
                                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(revenue)}
                                        </TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}
