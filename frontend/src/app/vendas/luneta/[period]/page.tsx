'use client'

import { useMemo, useState, useEffect, use } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Package, Target } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { SearchInput } from "@/components/ui/search-input"
import { Label } from "@/components/ui/label"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useInventory } from "@/hooks/use-inventory"
import { useGoalByPeriod, saveGoal, useGoalContext } from "@/hooks/use-sales"
import { useQueryClient } from "@tanstack/react-query"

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
    const queryClient = useQueryClient()
    const { data: inventoryItems, isLoading: inventoryLoading, error: inventoryError } = useInventory(500)
    const { data: savedGoalData, isLoading: goalLoading, error: goalError } = useGoalByPeriod(period)
    const { data: contextData, isLoading: contextLoading } = useGoalContext(period)

    const [selectedMonth, setSelectedMonth] = useState(period || "")
    const [monthlyGoals, setMonthlyGoals] = useState<Record<string, number>>({})
    const [searchTerm, setSearchTerm] = useState("")
    const [page, setPage] = useState(1)
    const pageSize = 8

    const monthOptions = useMemo(() => {
        const options = []
        const today = new Date()

        for (let i = -2; i < 10; i++) {
            const d = new Date(today.getFullYear(), today.getMonth() + i, 1)
            const yearStr = d.getFullYear().toString()
            const monthStr = (d.getMonth() + 1).toString().padStart(2, '0')
            options.push(`${yearStr}-${monthStr}`)
        }

        if (period && !options.includes(period)) {
            options.unshift(period)
        }

        return options
    }, [period])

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
        if (savedGoalData && savedGoalData.products && savedGoalData.products.length > 0 && products.length > 0) {
            const goals: Record<string, number> = {}
            savedGoalData.products.forEach((p: any) => {
                const prod = products.find(prod =>
                    (p.product_code && prod.sku?.trim() === p.product_code?.trim() && prod.sku !== "N/A") ||
                    prod.name === p.product_name
                )
                if (!prod) return
                goals[prod.id] = p.target_volume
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
    }, [savedGoalData, period, products])

    const isLoading = inventoryLoading || goalLoading || contextLoading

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

            // Invalidate cache so the weekly page loads fresh data
            await queryClient.invalidateQueries({ queryKey: ['goal'] })

            // Also save to localStorage for wizard state
            const payload = {
                selectedMonth,
                monthlyGoals,
            }
            localStorage.setItem(`salesGoals_${selectedMonth}`, JSON.stringify(payload))
            router.push(`/vendas/luneta/${selectedMonth}/weekly`)
        } catch (error) {
            console.error("Failed to save draft goal", error)
            alert("Erro ao salvar a meta mensal. Por favor, tente novamente.")
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-48 md:h-96">
                <div className="text-center space-y-3">
                    <Spinner size="lg" className="mx-auto" />
                    <p className="text-muted-foreground text-sm">Carregando produtos do estoque...</p>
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
                        <p className="text-sm text-rose-600 dark:text-rose-400">Verifique a conexão com o backend.</p>
                        <Button variant="outline" size="sm" onClick={() => router.push("/vendas/luneta")}>
                            Voltar para Lista
                        </Button>
                    </CardContent>
                </Card>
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
                            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">Meta Mensal</h1>
                            <p className="text-sm text-muted-foreground">Defina apenas o volume mensal. Depois ajuste o preco por periodo.</p>
                        </div>
                    </div>
                </div>
                <div data-slot="page-actions" className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <Select value={selectedMonth} onValueChange={(val) => {
                        setSelectedMonth(val)
                        router.push(`/vendas/luneta/${val}`)
                    }}>
                        <SelectTrigger className="w-40">
                            <Calendar className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                            <SelectValue placeholder="Selecione o mês" />
                        </SelectTrigger>
                        <SelectContent>
                            {monthOptions.map(m => (
                                <SelectItem key={m} value={m}>{m.replace('-', '/')}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" onClick={() => router.push("/vendas/luneta")} className="">
                        Voltar para Lista
                    </Button>
                </div>
            </div>

            <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
                        <Package className="h-4 w-4 text-primary" />
                        Meta Mensal (volume)
                    </CardTitle>
                    <CardDescription>
                        Defina quantos itens vender no mês. O volume semanal será distribuído automaticamente.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
                        <SearchInput
                            value={searchTerm}
                            onChange={(event) => {
                                setSearchTerm(event.target.value)
                                setPage(1)
                            }}
                            onClear={() => {
                                setSearchTerm("")
                                setPage(1)
                            }}
                            placeholder="Buscar por nome ou SKU..."
                            wrapperClassName="w-full lg:max-w-sm"
                        />
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span>{filteredProducts.length} produtos encontrados</span>
                            <span className="h-3 w-px bg-border" />
                            <span>{selectedCount} com meta definida</span>
                        </div>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-zinc-50/50 dark:bg-zinc-900/30 border-b border-zinc-200/80 dark:border-zinc-800/80 hover:bg-transparent">
                                <TableHead className="w-[35%] text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Produto</TableHead>
                                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">SKU</TableHead>
                                <TableHead className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Estoque</TableHead>
                                <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Vendas Mês Passado</TableHead>
                                <TableHead className="text-right text-nowrap text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Taxa Sucesso</TableHead>
                                <TableHead className="text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Meta mensal (itens)</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {pagedProducts.map((product) => {
                                const pContext = contextData?.products?.find((p: any) => p.product_code === product.sku)

                                return (
                                    <TableRow key={product.id}>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-foreground">{product.name}</span>
                                                <span className="text-xs text-muted-foreground font-mono tabular-nums">Custo médio: R$ {product.cost.toFixed(2)}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-xs font-mono text-muted-foreground">{product.sku}</TableCell>
                                        <TableCell>
                                            <Badge variant="zinc" size="xs" className="font-mono">
                                                {product.stock} un
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-medium font-mono tabular-nums">
                                            {pContext?.last_month_sales || 0} un
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {pContext?.success_rate != null ? (
                                                <Badge
                                                    variant={
                                                        pContext.success_rate >= 100
                                                            ? "success"
                                                            : pContext.success_rate >= 80
                                                                ? "warning"
                                                                : "danger"
                                                    }
                                                    size="xs"
                                                    className="font-mono"
                                                >
                                                    {pContext.success_rate}%
                                                </Badge>
                                            ) : (
                                                <span className="text-muted-foreground">—</span>
                                            )}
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
                                )
                            })}
                        </TableBody>
                    </Table>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mt-4">
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(prev => Math.max(1, prev - 1))}
                                disabled={page === 1}
                                className="h-8 text-xs"
                            >
                                Anterior
                            </Button>
                            <span className="text-xs text-muted-foreground">Pagina {page} de {totalPages}</span>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={page === totalPages}
                                className="h-8 text-xs"
                            >
                                Proxima
                            </Button>
                        </div>
                        <Button size="sm" disabled={selectedCount === 0 || isSaving} onClick={handleContinue} className="h-8 text-xs">
                            {isSaving ? "Salvando rascunho..." : "Continuar para Meta Semanal"}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
