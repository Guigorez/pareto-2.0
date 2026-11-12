'use client'

import { use, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, CheckCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { KpiCard, KpiGrid } from "@/components/layout/page"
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
                    <Spinner size="lg" className="mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando resumo...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4 max-w-7xl mx-auto py-4 px-3 md:space-y-6 md:py-8 md:px-6 pb-[env(safe-area-inset-bottom)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                        Resumo da Estratégia <CheckCircle className="h-5 w-5 text-emerald-500" />
                    </h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        Consolidação das metas para <strong className="text-foreground">{selectedMonth}</strong>.
                    </p>
                </div>
                <div data-slot="page-actions" className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                    <Button variant="outline" size="sm" disabled={isSaving} onClick={() => router.push(`/vendas/luneta/${period}/weekly`)} className="w-full sm:w-auto">
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Voltar e Editar
                    </Button>
                    <Button
                        size="sm"
                        className="w-full sm:w-auto"
                        onClick={handleConfirm}
                        disabled={isSaving}
                    >
                        {isSaving ? "Salvando..." : "Confirmar Meta"}
                    </Button>
                </div>
            </div>

            {/* KPI Cards */}
            <KpiGrid cols={3}>
                <KpiCard
                    title="Faturamento Projetado"
                    value={new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue)}
                    animateValue={false}
                    badge={<Badge variant="indigo" size="xs">Projeção</Badge>}
                    subtitle="Baseado nos preços semanais"
                />
                <KpiCard
                    title="Volume Total"
                    value={
                        <>
                            {totalVolume.toLocaleString('pt-BR')}{" "}
                            <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400 font-sans">un</span>
                        </>
                    }
                    animateValue={false}
                    badge={<Badge variant="zinc" size="xs">Meta</Badge>}
                    subtitle="Meta de vendas total"
                />
                <KpiCard
                    title="Ticket Médio Projetado"
                    value={
                        totalVolume > 0
                            ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue / totalVolume)
                            : 'R$ 0,00'
                    }
                    animateValue={false}
                    badge={<Badge variant="emerald" size="xs">Ponderado</Badge>}
                    subtitle="Média ponderada por volume"
                />
            </KpiGrid>

            {/* Breakdown Table */}
            <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardHeader>
                    <CardTitle className="text-base font-semibold tracking-tight">Detalhamento por Produto</CardTitle>
                    <CardDescription>Confira as metas individuais antes de finalizar.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-zinc-50/50 dark:bg-zinc-900/30 border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-transparent">
                                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Produto</TableHead>
                                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">SKU</TableHead>
                                <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Volume (un)</TableHead>
                                <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Fat. Projetado</TableHead>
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
                                        <TableCell className="font-mono text-xs text-muted-foreground">{product.sku}</TableCell>
                                        <TableCell className="text-right font-mono font-semibold tabular-nums">{volume}</TableCell>
                                        <TableCell className="text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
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
