'use client'

import { useMemo, useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Package, Search, Target } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { useInventory } from "@/hooks/use-inventory"
import { useGoalByPeriod, saveGoal } from "@/hooks/use-sales"

interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
}

interface GoalsPageProps {
    params: Promise<{
        period: string
    }>
}

export default function GoalsPage({ params }: GoalsPageProps) {
    const { period } = use(params)
    const router = useRouter()
    const { data: inventoryItems, isLoading: inventoryLoading, error: inventoryError } = useInventory(500)
    const { data: savedGoalData, isLoading: goalLoading, error: goalError } = useGoalByPeriod(period)

    const [selectedMonth, setSelectedMonth] = useState(period || "")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [searchTerm, setSearchTerm] = useState("")
    const [page, setPage] = useState(1)
    const pageSize = 8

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

    // Load saved goals on mount/change of month
    useEffect(() => {
        // First priority: Data from API
        if (savedGoalData && savedGoalData.products && savedGoalData.products.length > 0) {
            const goals: Record<string, number> = {}
            savedGoalData.products.forEach((p: any) => {
                if (!p.material_id) return
                goals[p.material_id.toString()] = p.target_volume
            })
            setMonthlyGoals(goals)
            return
        }

        // Second priority: localStorage (unsaved changes in current wizard session)
        const saved = localStorage.getItem(`salesGoals_${period}`)
        if (saved) {
            try {
                const parsed = JSON.parse(saved)
                if (parsed.monthlyGoals) {
                    setMonthlyGoals(parsed.monthlyGoals)
                }
            } catch (e) {
                console.error("Failed to parse saved goals", e)
            }
        }
    }, [savedGoalData, period])

    const isLoading = inventoryLoading || goalLoading

    const filteredProducts = useMemo(() => {
        const term = searchTerm.trim().toLowerCase()
        if (!term) return products
        return products.filter((product) => {
            return product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term)
        })
    }, [searchTerm, products])

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
    const pagedProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize)
    const selectedCount = Object.values(monthlyGoals).filter((value) => value > 0).length

    const handleMonthlyChange = (productId: string, value: number) => {
        setMonthlyGoals(prev => ({ ...prev, [productId]: value }))
    }

    const [isSaving, setIsSaving] = useState(false)

    const handleContinue = async () => {
        setIsSaving(true)
        try {
            // Prepare draft payload
            const activeProducts = products.filter(p => (monthlyGoals[p.id] || 0) > 0)
            const productsPayload = activeProducts.map(p => ({
                material_id: parseInt(p.id),
                product_code: p.sku,
                product_name: p.name,
                target_volume: monthlyGoals[p.id] || 0,
                weekly_config: [] // No weekly config yet
            }))

            // Save to DB as draft
            await saveGoal(period, productsPayload, "draft")

            // Also save to localStorage for wizard state
            const payload = {
                selectedMonth,
                monthlyGoals,
            }
            localStorage.setItem(`salesGoals_${selectedMonth}`, JSON.stringify(payload))
            router.push(`/sales/goals/${selectedMonth}/weekly`)
        } catch (error) {
            console.error("Failed to save draft goal", error)
            // Continue anyway as localStorage is the primary wizard state
            router.push(`/sales/goals/${selectedMonth}/weekly`)
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="text-center space-y-3">
                    <div className="rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando produtos do estoque...</p>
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
                        <p className="text-sm text-red-500">Verifique a conexão com o backend.</p>
                        <Button variant="outline" size="sm" onClick={() => router.push("/sales/goals")}>
                            Voltar para Lista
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
                            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Meta Mensal</h1>
                            <p className="text-muted-foreground">Defina apenas o volume mensal. Depois ajuste o preco por periodo.</p>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-7 px-3 text-xs">
                        <Calendar className="h-3.5 w-3.5 mr-1" />
                        {selectedMonth.replace('-', '/')} • 4 semanas
                    </Badge>
                    <Button variant="outline" size="sm" onClick={() => router.push("/sales/goals")}>
                        Voltar para Lista
                    </Button>
                </div>
            </div>

            <Card className="border border-slate-200">
                <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2">
                        <Package className="h-4 w-4" />
                        Meta Mensal (volume)
                    </CardTitle>
                    <CardDescription>
                        Defina quantos itens vender no mes. O volume semanal sera distribuido automaticamente.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
                        <div className="relative w-full lg:max-w-sm">
                            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                value={searchTerm}
                                onChange={(event) => {
                                    setSearchTerm(event.target.value)
                                    setPage(1)
                                }}
                                placeholder="Buscar por nome ou SKU"
                                className="pl-9"
                            />
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span>{filteredProducts.length} produtos encontrados</span>
                            <span className="h-3 w-px bg-slate-200" />
                            <span>{selectedCount} com meta definida</span>
                        </div>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50">
                                <TableHead className="w-[45%]">Produto</TableHead>
                                <TableHead>SKU</TableHead>
                                <TableHead>Estoque</TableHead>
                                <TableHead className="text-right">Meta mensal (itens)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {pagedProducts.map((product) => (
                                <TableRow key={product.id}>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-slate-900">{product.name}</span>
                                            <span className="text-xs text-muted-foreground">Custo medio: R$ {product.cost.toFixed(2)}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">{product.sku}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary" className="text-xs">
                                            {product.stock} un
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Label className="sr-only">Meta mensal</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                className="w-28 text-right font-semibold"
                                                value={monthlyGoals[product.id] || 0}
                                                onChange={(event) => handleMonthlyChange(product.id, Number(event.target.value))}
                                            />
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mt-4">
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                                disabled={page === 1}
                            >
                                Anterior
                            </Button>
                            <span className="text-xs text-muted-foreground">Pagina {page} de {totalPages}</span>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={page === totalPages}
                            >
                                Proxima
                            </Button>
                        </div>
                        <Button size="sm" disabled={selectedCount === 0 || isSaving} onClick={handleContinue}>
                            {isSaving ? "Salvando rascunho..." : "Continuar para Meta Semanal"}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
