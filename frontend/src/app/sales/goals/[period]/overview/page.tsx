'use client'

import { use, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, CheckCircle, TrendingUp, DollarSign, Package } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
    const router = useRouter()
    const { data: inventoryItems } = useInventory(500)

    const [selectedMonth, setSelectedMonth] = useState(period || "janeiro-2026")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [weeklyPrices, setWeeklyPrices] = useState<Record<string, number[]>>({})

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

    // Load Data
    useEffect(() => {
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
    }, [period])

    // Calculations
    const activeProducts = products.filter(p => (monthlyGoals[p.id] || 0) > 0)

    const totalVolume = Object.values(monthlyGoals).reduce((a, b) => a + b, 0)

    const totalRevenue = activeProducts.reduce((acc, product) => {
        const volume = monthlyGoals[product.id] || 0
        // Calculate average price derived from weekly prices (or use base calc)
        // For simplicity in overview, we can sum (weeklyVolume * weeklyPrice)
        // Re-distribute volume logic locally or simplified:

        const prices = weeklyPrices[product.id] || []
        // Distribution Logic (same as weekly page)
        const weekCount = 4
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

    return (
        <div className="space-y-6 max-w-[1400px] mx-auto py-8 px-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                        Resumo da Estratégia <CheckCircle className="h-6 w-6 text-emerald-500" />
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        Consolidação das metas para <strong>{selectedMonth}</strong>.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => router.push(`/sales/goals/${period}/weekly`)}>
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Voltar e Editar
                    </Button>
                    <Button className="bg-emerald-600 hover:bg-emerald-700">
                        Confirmar Meta
                    </Button>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="bg-slate-900 text-white border-none shadow-lg">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-400 uppercase tracking-wider">
                            Faturamento Projetado
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-white">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalRevenue)}
                        </div>
                        <p className="text-xs text-emerald-400 mt-1 flex items-center">
                            <TrendingUp className="h-3 w-3 mr-1" />
                            Baseado nos preços semanais
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Volume Total
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-slate-900">
                            {totalVolume} <span className="text-lg font-normal text-slate-500">uni.</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Meta de vendas total
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Ticket Médio Projetado
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold text-slate-900">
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
                            <TableRow className="bg-slate-50">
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
                                const weekCount = 4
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
