'use client'

import { useState, useMemo } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button" // Assuming Button exists
import { Separator } from "@/components/ui/separator"
import { Brain, Scale, TrendingUp, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
// Recharts imports for History
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ReferenceLine } from 'recharts'


interface Product {
    id: string
    name: string
    sku: string
    stock: number
    cost: number
    price: number
    dailySales: number
    leadTime: number
    abc: 'A' | 'B' | 'C'
}

interface ProductStrategySheetProps {
    product: Product | null
    isOpen: boolean
    onOpenChange: (open: boolean) => void
}

export function ProductStrategySheet({ product, isOpen, onOpenChange }: ProductStrategySheetProps) {
    // --- 1. Pricing Simulator State ---
    const [priceAdjustment, setPriceAdjustment] = useState(0) // Percentage -50 to +50

    // --- 2. EOQ Model State ---
    const [orderingCost, setOrderingCost] = useState(50) // Custo Fixo por Pedido
    const [holdingCostRate, setHoldingCostRate] = useState(0.15) // % ao ano (15%)

    if (!product) return null

    // --- Pricing Logic ---
    const currentRevenue = product.dailySales * product.price
    const newPrice = product.price * (1 + (priceAdjustment / 100))
    // Elasticidade -1.5 (Elástica)
    const demandChangePct = priceAdjustment * -1.5
    const newDailySales = Math.max(0, product.dailySales * (1 + (demandChangePct / 100)))
    const projectedRevenue = newDailySales * newPrice
    const revenueDiff = projectedRevenue - currentRevenue
    const isPositive = revenueDiff >= 0

    // --- EOQ Logic ---
    const annualDemand = product.dailySales * 365
    const holdingCostPerUnit = product.cost * holdingCostRate
    // EOQ = Sqrt((2 * D * S) / H)
    const eoq = Math.sqrt((2 * annualDemand * orderingCost) / holdingCostPerUnit) || 0
    const optimalOrderFrequency = eoq / (product.dailySales || 1) // Days

    // --- History Mock Data (Stable random walk around sales) ---
    const historyData = Array.from({ length: 12 }, (_, i) => ({
        month: `Mês ${i + 1}`,
        sales: Math.max(0, product.dailySales * 30 + (Math.random() * 20 - 10))
    }))
    const marketPrice = product.price * (Math.random() > 0.5 ? 1.1 : 0.9)


    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
                <SheetHeader>
                    <div className="flex items-center gap-2 mb-2">
                        <Badge variant={product.abc === 'A' ? 'default' : 'secondary'} className="bg-slate-900">
                            Classe {product.abc}
                        </Badge>
                        {product.stock === 0 && <Badge variant="destructive">Ruptura</Badge>}
                        {product.stock / product.dailySales > 180 && <Badge className="bg-blue-600">Excesso</Badge>}
                    </div>
                    <SheetTitle>{product.name}</SheetTitle>
                    <SheetDescription> SKU: {product.sku} • Estoque: {product.stock} un</SheetDescription>
                </SheetHeader>

                <div className="space-y-6 mt-6">

                    {/* 1. Elasticity Simulator */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Brain className="h-4 w-4 text-purple-600" />
                                Simulador de Preço (Elasticidade)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-muted-foreground">Ajuste de Preço</span>
                                <span className={cn("font-bold", priceAdjustment > 0 ? "text-red-500" : "text-green-500")}>
                                    {priceAdjustment > 0 ? '+' : ''}{priceAdjustment}%
                                </span>
                            </div>
                            <Slider
                                value={[priceAdjustment]}
                                onValueChange={(vals) => setPriceAdjustment(vals[0])}
                                min={-50}
                                max={50}
                                step={5}
                                className="py-2"
                            />

                            <div className="flex justify-between items-center pt-2">
                                <div>
                                    <p className="text-xs text-muted-foreground uppercase">Preço Projetado</p>
                                    <p className="font-bold text-lg">
                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(newPrice)}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs text-muted-foreground uppercase">Receita Est. / Dia</p>
                                    <div className="flex items-center justify-end gap-1">
                                        <p className={cn("font-bold text-lg", isPositive ? "text-emerald-600" : "text-red-600")}>
                                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(projectedRevenue)}
                                        </p>
                                        {isPositive ? <TrendingUp className="h-4 w-4 text-emerald-600" /> : <TrendingDown className="h-4 w-4 text-red-600" />}
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Antigo: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(currentRevenue)}
                                    </p>
                                </div>
                            </div>
                            <div className="text-xs text-slate-400 italic">
                                *Considerando Elasticidade Padrão de -1.5 (Demanda cai 1.5x mais rápido que aumento de preço)
                            </div>
                        </CardContent>
                    </Card>

                    {/* 2. EOQ Model */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2">
                                <Scale className="h-4 w-4 text-blue-600" />
                                Lote Econômico de Compra (EOQ)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <Label className="text-xs text-muted-foreground">Custo do Pedido (R$)</Label>
                                    <Input
                                        type="number"
                                        value={orderingCost}
                                        onChange={(e) => setOrderingCost(Number(e.target.value))}
                                        className="h-8"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs text-muted-foreground">Custo Carregar (% a.a.)</Label>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        value={holdingCostRate}
                                        onChange={(e) => setHoldingCostRate(Number(e.target.value))}
                                        className="h-8"
                                    />
                                </div>
                            </div>

                            <div className="bg-slate-50 p-3 rounded-md border text-center">
                                <p className="text-xs text-slate-500 uppercase tracking-widest mb-1">Recomendação do Modelo</p>
                                <p className="text-sm text-slate-700">
                                    Comprar <span className="font-bold text-lg text-slate-900">{Math.round(eoq)} unidades</span> a cada <span className="font-bold">{Math.round(optimalOrderFrequency)} dias</span>.
                                </p>
                            </div>
                        </CardContent>
                    </Card>

                    {/* 3. History Chart */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-base flex items-center gap-2">
                                <TrendingUp className="h-4 w-4 text-emerald-600" />
                                Histórico vs Mercado
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="h-[200px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={historyData}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                    <XAxis dataKey="month" hide />
                                    <YAxis width={30} />
                                    <RechartsTooltip />
                                    <Line type="monotone" dataKey="sales" stroke="#0f172a" strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>

                </div>
            </SheetContent>
        </Sheet>
    )
}
