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
import { Brain, Scale, TrendingUp, TrendingDown, AlertTriangle, Plane, HelpCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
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
    trend?: number[]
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

    // --- History Logic (Real Trend) ---
    // If we have real trend data, map it. Otherwise fallback to empty.
    const trendData = (product.trend || []).map((val, i) => ({
        day: `Dia ${i + 1}`,
        sales: val
    }))

    // Fallback if no trend data (e.g. new product)
    const showChart = trendData.length > 0 && trendData.some(d => d.sales > 0)

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
                <SheetHeader>
                    <div className="flex items-center gap-2 mb-2">
                        <Badge variant={product.abc === 'A' ? 'default' : 'secondary'} className={cn(
                            product.abc === 'A' ? "bg-emerald-600 hover:bg-emerald-700" :
                                product.abc === 'B' ? "bg-amber-600 hover:bg-amber-700" : "bg-slate-600 hover:bg-slate-700"
                        )}>
                            Classe {product.abc}
                        </Badge>
                        {product.stock === 0 && <Badge variant="destructive">Ruptura</Badge>}
                        {product.dailySales > 0 && (product.stock / product.dailySales > 180) && <Badge className="bg-blue-600">Excesso</Badge>}
                    </div>
                    <SheetTitle>{product.name}</SheetTitle>
                    <SheetDescription> SKU: {product.sku} • Estoque: {product.stock} un</SheetDescription>
                </SheetHeader>

                <div className="space-y-6 mt-6">

                    {/* 1. Elasticity Simulator */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Brain className="h-4 w-4 text-purple-600" />
                                    Simulador de Preço (Elasticidade)
                                </CardTitle>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-[200px]">
                                        <p><strong>Impacto de Preço</strong></p>
                                        <p className="mt-1 text-xs">Simula como a demanda reage à mudança de preço. Baseado na elasticidade estimada (-1.5).</p>
                                    </TooltipContent>
                                </Tooltip>
                            </div>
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
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Scale className="h-4 w-4 text-blue-600" />
                                    Lote Econômico (EOQ)
                                </CardTitle>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-[200px]">
                                        <p><strong>Lote Econômico de Compra</strong></p>
                                        <p className="mt-1 text-xs">Calcula a quantidade ideal de compra para equilibrar custos de pedido vs custos de armazenamento.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </div>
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

                    {/* 3. Stock Health & Lifecycle - SIDE BY SIDE */}
                    <div className="grid grid-cols-2 gap-4">
                        {/* Health Thermometer */}
                        <Card className="border-slate-200 shadow-sm">
                            <CardHeader className="pb-2 p-4">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-sm font-medium text-slate-500">Saúde do Estoque</CardTitle>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <HelpCircle className="h-3 w-3 text-slate-400 cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                        </TooltipTrigger>
                                        <TooltipContent className="max-w-[200px]">
                                            <p><strong>Cobertura (Dias)</strong></p>
                                            <p className="mt-1 text-xs">Indica se você tem estoque demais (Excesso) ou de menos (Risco/Crítico) para a demanda atual.</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                <div className="space-y-2">
                                    <div className="flex justify-between items-end">
                                        <span className="text-2xl font-bold text-slate-900">{Math.round(product.stock / (product.dailySales || 1))} dias</span>
                                        <span className={cn(
                                            "text-xs font-bold px-2 py-0.5 rounded-full",
                                            (product.stock / (product.dailySales || 1)) < 30 ? "bg-red-100 text-red-700" :
                                                (product.stock / (product.dailySales || 1)) > 90 ? "bg-amber-100 text-amber-700" :
                                                    "bg-emerald-100 text-emerald-700"
                                        )}>
                                            {(product.stock / (product.dailySales || 1)) < 30 ? "Crítico" :
                                                (product.stock / (product.dailySales || 1)) > 90 ? "Excesso" : "Saudável"}
                                        </span>
                                    </div>
                                    {/* Visual Gauge Bar */}
                                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                                        {/* Critical Zone (0-30d) */}
                                        <div className="h-full bg-red-400 w-[25%]" title="Crítico (<30d)" />
                                        {/* Healthy Zone (30-90d) */}
                                        <div className="h-full bg-emerald-400 w-[50%]" title="Saudável (30-90d)" />
                                        {/* Excess Zone (>90d) */}
                                        <div className="h-full bg-amber-400 w-[25%]" title="Excesso (>90d)" />
                                    </div>
                                    {/* Pointer/Marker logic can be complex, simplifying to just status text for now */}
                                    <p className="text-xs text-muted-foreground text-center pt-1">
                                        Meta: 45 dias
                                    </p>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Lifecycle Status */}
                        <Card className="border-slate-200 shadow-sm">
                            <CardHeader className="pb-2 p-4">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-sm font-medium text-slate-500">Ciclo de Vida</CardTitle>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <HelpCircle className="h-3 w-3 text-slate-400 cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                        </TooltipTrigger>
                                        <TooltipContent className="max-w-[200px]">
                                            <p><strong>Tendência</strong></p>
                                            <p className="mt-1 text-xs">Analisa se as vendas estão subindo (Acelerando) ou caindo (Declínio) comparando quinzenas.</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 pt-0">
                                {(() => {
                                    // Calculate simple trend slope
                                    const trend = product.trend || []
                                    let status = "Estável"
                                    let icon = <Scale className="h-5 w-5 text-slate-400" />
                                    let color = "text-slate-600"

                                    if (trend.length >= 14) {
                                        const firstHalf = trend.slice(0, 14).reduce((a, b) => a + b, 0)
                                        const secondHalf = trend.slice(-14).reduce((a, b) => a + b, 0)
                                        const change = firstHalf > 0 ? ((secondHalf - firstHalf) / firstHalf) : 0

                                        if (change > 0.15) {
                                            status = "Acelerando 🚀"
                                            icon = <TrendingUp className="h-5 w-5 text-emerald-600" />
                                            color = "text-emerald-700"
                                        } else if (change < -0.15) {
                                            status = "Declínio 📉"
                                            icon = <TrendingDown className="h-5 w-5 text-red-600" />
                                            color = "text-red-700"
                                        }
                                    }

                                    return (
                                        <div className="flex flex-col items-center justify-center space-y-2 py-1">
                                            {icon}
                                            <span className={cn("text-lg font-bold", color)}>{status}</span>
                                            <p className="text-xs text-center text-muted-foreground">
                                                Baseado nos últimos 30 dias
                                            </p>
                                        </div>
                                    )
                                })()}
                            </CardContent>
                        </Card>
                    </div>

                    {/* 4. Repurchase Planning (New) */}
                    <Card className="border-slate-200 shadow-sm border-l-4 border-l-blue-600">
                        <CardHeader className="pb-2 p-4">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Plane className="h-4 w-4 text-blue-600" />
                                    Inteligência de Recompra (Importação)
                                </CardTitle>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-[200px]">
                                        <p><strong>Sugestão de Compra</strong></p>
                                        <p className="mt-1 text-xs">Algoritmo que cruza Curva ABC, Tendência e Lead Time para sugerir SE e QUANDO comprar.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </div>
                        </CardHeader>
                        <CardContent className="p-4 pt-0 space-y-4">
                            {(() => {
                                // 1. Worth it? (Vale a pena?)
                                // Rules:
                                // - Class A/B + Stable/Growing -> YES (Strong)
                                // - Class C + Declining -> NO (Discontinue)
                                // - Else -> REVIEW
                                let recommendation = "Revisar"
                                let recColor = "text-amber-600"
                                let recBg = "bg-amber-50"
                                let reason = "Performance mista"

                                const isGrowth = (product.trend || []).slice(-7).reduce((a, b) => a + b, 0) > (product.trend || []).slice(0, 7).reduce((a, b) => a + b, 0)

                                if ((product.abc === 'A' || product.abc === 'B') && isGrowth !== false) { // Assuming stable is fine
                                    recommendation = "Importar"
                                    recColor = "text-emerald-700"
                                    recBg = "bg-emerald-50"
                                    reason = "Alta relevância e demanda ativa"
                                } else if (product.abc === 'C' && !isGrowth) {
                                    recommendation = "Descontinuar"
                                    recColor = "text-slate-600"
                                    recBg = "bg-slate-100"
                                    reason = "Baixo volume e tendência de queda"
                                }

                                // 2. When? (Quando?)
                                // Logic: Stockout Date - Lead Time (e.g., 60 days for Import)
                                const importLeadTime = 60 // Hardcoded for "Import" context
                                const daysOfStock = product.stock / (product.dailySales || 0.01)
                                const daysUntilOrder = Math.floor(daysOfStock - importLeadTime)

                                let orderAction = ""
                                let orderTimeColor = ""

                                if (daysUntilOrder <= 0) {
                                    orderAction = "PEDIR AGORA (Urgente)"
                                    orderTimeColor = "text-red-600 font-bold"
                                } else if (daysUntilOrder < 15) {
                                    orderAction = `Pedir em ${daysUntilOrder} dias`
                                    orderTimeColor = "text-amber-600 font-bold"
                                } else {
                                    orderAction = `Aguardar (${daysUntilOrder} dias de margem)`
                                    orderTimeColor = "text-emerald-600"
                                }

                                return (
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className={cn("p-3 rounded-lg border", recBg, "border-opacity-50 border-gray-200")}>
                                            <p className="text-xs uppercase tracking-wider opacity-70 mb-1">Veredito</p>
                                            <p className={cn("text-lg font-bold", recColor)}>{recommendation}</p>
                                            <p className="text-[10px] opacity-80 leading-tight mt-1">{reason}</p>
                                        </div>
                                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                                            <p className="text-xs uppercase tracking-wider text-slate-500 mb-1">Timing (Lead: {importLeadTime}d)</p>
                                            <p className={cn("text-sm", orderTimeColor)}>{orderAction}</p>
                                            <p className="text-[10px] text-slate-400 mt-1">
                                                Cobertura atual: {Math.round(daysOfStock)} dias
                                            </p>
                                        </div>
                                    </div>
                                )
                            })()}
                        </CardContent>
                    </Card>

                    {/* 5. Real Trend Chart */}
                    <Card className="border-slate-200 shadow-sm">
                        <CardHeader className="pb-2">
                            <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                                        Tendência de Vendas (30 dias)
                                    </CardTitle>
                                    <CardDescription>Volume diário de vendas do último mês</CardDescription>
                                </div>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-[200px]">
                                        <p><strong>Histórico Real</strong></p>
                                        <p className="mt-1 text-xs">Gráfico diário de vendas. Ajuda a identificar picos, sazonalidade e quedas abruptas de demanda.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </div>
                        </CardHeader>
                        <CardContent className="h-[200px] w-full">
                            {showChart ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={trendData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.5} />
                                        <XAxis dataKey="day" hide />
                                        <YAxis width={30} fontSize={10} tickLine={false} axisLine={false} />
                                        <RechartsTooltip
                                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                            labelStyle={{ color: '#64748b', fontSize: '12px' }}
                                        />
                                        <Line type="monotone" dataKey="sales" name="Vendas" stroke="#0f172a" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                                    </LineChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm">
                                    <AlertTriangle className="h-8 w-8 mb-2 opacity-50" />
                                    <p>Sem dados de vendas recentes</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                </div>
            </SheetContent>
        </Sheet>
    )
}
