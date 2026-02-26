'use client'

import { useState, useEffect } from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Brain, Scale, TrendingUp, TrendingDown, AlertTriangle, Plane, HelpCircle, Loader2, Activity, DollarSign, Wallet } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

// Forecast imports
import { forecastApi, SkuForecast } from '@/api/forecast'
import { ForecastChart } from '@/components/modules/forecasting/ForecastChart'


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

    // --- 2. Financial Assessment Logic (Replaces Import Simulator) ---
    // (Inputs Removidos - Agora a tela é apenas de Avaliação Honesta)

    // --- 3. Forecast State ---
    const [forecastData, setForecastData] = useState<SkuForecast | null>(null)
    const [loadingForecast, setLoadingForecast] = useState(false)
    const [horizon, setHorizon] = useState<30 | 60 | 90>(30)

    useEffect(() => {
        let mounted = true
        if (isOpen && product?.sku) {
            setLoadingForecast(true)
            forecastApi.getSku(product.sku)
                .then(data => {
                    if (mounted) setForecastData(data)
                })
                .catch(err => {
                    console.error('Failed to load forecast', err)
                    if (mounted) setForecastData(null)
                })
                .finally(() => {
                    if (mounted) setLoadingForecast(false)
                })
        } else {
            setForecastData(null)
        }
        return () => { mounted = false }
    }, [isOpen, product?.sku])

    if (!product) return null

    // Calculate intelligent average daily demand.
    const averageDailyForecast = forecastData ? (forecastData.totals.forecast_30d / 30) : (product.dailySales || 1)

    // --- Pricing Logic ---
    const currentRevenue = averageDailyForecast * product.price
    const newPrice = product.price * (1 + (priceAdjustment / 100))
    // Elasticidade -1.5 (Elástica)
    const demandChangePct = priceAdjustment * -1.5
    const newDailySales = Math.max(0, averageDailyForecast * (1 + (demandChangePct / 100)))
    const projectedRevenue = newDailySales * newPrice
    const revenueDiff = projectedRevenue - currentRevenue
    const isPositive = revenueDiff >= 0

    // --- 2. Financial Assessment Logic ---
    const totalInvestedCapital = product.stock * product.cost;
    const projectedGrossProfit = product.stock * (product.price - product.cost);
    const grossMarginPct = product.price > 0 ? ((product.price - product.cost) / product.price) * 100 : 0;

    // Estimativa de Imposto (ex 15%) ou Custo de Capital: opcional para a análise financeira.
    const expectedYield = totalInvestedCapital > 0 ? (projectedGrossProfit / totalInvestedCapital) : 0;

    // --- Forecast Integration Logic ---
    // Use Holt-Winters forecast for stockout days if available, otherwise fallback to simple daily average
    const stockDays = forecastData?.stockout?.days_until_stockout ?? Math.round(product.stock / (product.dailySales || 1))

    // --- History Logic (Real Trend) ---
    // Will be completely replaced by real forecast API data 
    const trendData = (product.trend || []).map((val, i) => ({
        day: `Dia ${i + 1}`,
        sales: val
    }))

    // --- Computed UI State: Tendência Projetada ---
    let trendStatus = "Estável"
    let trendIcon = <Scale className="h-5 w-5 text-slate-400" />
    let trendColor = "text-slate-600"
    let trendSubtext = "Últimos 30 dias"
    let hasAiTrend = false

    if (forecastData && forecastData.historical.length > 0 && forecastData.totals.forecast_30d > 0) {
        hasAiTrend = true
        // Pegamos as vendas reais dos últimos 30 dias disponíveis no histórico
        const last30Real = forecastData.historical.slice(-30).reduce((a, b) => a + b.qty, 0)
        const next30Forecast = forecastData.totals.forecast_30d

        const change = last30Real > 0 ? ((next30Forecast - last30Real) / last30Real) : 0
        trendSubtext = "Próximos 30 dias"

        if (change > 0.05) {
            trendStatus = `Alta de ${(change * 100).toFixed(0)}% 🚀`
            trendIcon = <TrendingUp className="h-5 w-5 text-emerald-600" />
            trendColor = "text-emerald-700"
        } else if (change < -0.05) {
            trendStatus = `Queda de ${(Math.abs(change) * 100).toFixed(0)}% 📉`
            trendIcon = <TrendingDown className="h-5 w-5 text-red-600" />
            trendColor = "text-red-700"
        } else {
            trendStatus = "Estável ⚖️"
            trendIcon = <Scale className="h-5 w-5 text-slate-400" />
            trendColor = "text-slate-600"
        }
    } else {
        const trend = product.trend || []
        if (trend.length >= 14) {
            const firstHalf = trend.slice(0, 14).reduce((a, b) => a + b, 0)
            const secondHalf = trend.slice(-14).reduce((a, b) => a + b, 0)
            const change = firstHalf > 0 ? ((secondHalf - firstHalf) / firstHalf) : 0

            if (change > 0.15) {
                trendStatus = "Acelerando 🚀"
                trendIcon = <TrendingUp className="h-5 w-5 text-emerald-600" />
                trendColor = "text-emerald-700"
            } else if (change < -0.15) {
                trendStatus = "Declínio 📉"
                trendIcon = <TrendingDown className="h-5 w-5 text-red-600" />
                trendColor = "text-red-700"
            }
        }
    }

    // --- Computed UI State: Inteligência de Recompra ---
    let repurchaseRec = "Revisar"
    let repurchaseColor = "text-amber-600"
    let repurchaseReason = "Performance mista"

    const isGrowth = (product.trend || []).slice(-7).reduce((a, b) => a + b, 0) > (product.trend || []).slice(0, 7).reduce((a, b) => a + b, 0)

    if ((product.abc === 'A' || product.abc === 'B') && isGrowth !== false) {
        repurchaseRec = "Importar"
        repurchaseColor = "text-emerald-600"
        repurchaseReason = "Alta relevância e demanda ativa"
    } else if (product.abc === 'C' && !isGrowth) {
        repurchaseRec = "Descontinuar"
        repurchaseColor = "text-slate-500"
        repurchaseReason = "Baixo volume e tendência de queda"
    }

    const importLeadTime = 60
    const daysUntilOrder = Math.floor(stockDays - importLeadTime)

    let orderAction = ""
    let orderTimeColor = ""
    let orderTimeBg = ""

    if (daysUntilOrder <= 0) {
        orderAction = "PEDIR AGORA"
        orderTimeColor = "text-red-700 font-bold"
        orderTimeBg = "bg-red-50"
    } else if (daysUntilOrder < 15) {
        orderAction = `Pedir em ${daysUntilOrder} dias`
        orderTimeColor = "text-amber-700 font-bold"
        orderTimeBg = "bg-amber-50"
    } else {
        orderAction = `Aguardar (${daysUntilOrder}d)`
        orderTimeColor = "text-indigo-700 font-semibold"
        orderTimeBg = "bg-indigo-50"
    }

    return (
        <Sheet open={isOpen} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-[850px] overflow-y-auto px-6 py-6 border-l shadow-2xl bg-white">
                <SheetHeader className="pb-4 border-b">
                    <div className="flex justify-between items-start mb-1">
                        <div>
                            <SheetTitle className="text-2xl font-black tracking-tight text-slate-900 flex items-center gap-2">
                                {product.name}
                            </SheetTitle>
                            <SheetDescription className="text-sm mt-1 mb-3">
                                <span className="font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded mr-2">{product.sku}</span>
                                <span className="text-slate-600 font-medium tracking-tight">Estoque Físico: <span className="text-slate-900">{product.stock} un</span></span>
                            </SheetDescription>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={cn(
                            "shadow-sm border-none font-bold text-white px-2.5 py-0.5 uppercase tracking-wide",
                            product.abc === 'A' ? "bg-emerald-500" :
                                product.abc === 'B' ? "bg-amber-500" : "bg-slate-500"
                        )}>
                            Curva {product.abc}
                        </Badge>
                        {product.stock === 0 ? (
                            <Badge variant="destructive" className="shadow-sm font-bold uppercase tracking-wide">Ruptura Total</Badge>
                        ) : stockDays < 30 ? (
                            <Badge variant="destructive" className="bg-red-500 shadow-sm font-bold uppercase tracking-wide">Estoque Crítico</Badge>
                        ) : stockDays > 90 ? (
                            <Badge className="bg-amber-500 hover:bg-amber-600 shadow-sm text-white font-bold border-transparent uppercase tracking-wide">Excesso</Badge>
                        ) : (
                            <Badge className="bg-emerald-500 hover:bg-emerald-600 shadow-sm text-white font-bold border-transparent uppercase tracking-wide">Saudável</Badge>
                        )}
                        {hasAiTrend && (
                            <Badge variant="secondary" className="bg-indigo-100 text-indigo-700 hover:bg-indigo-200 border-indigo-200 shadow-sm gap-1 ml-auto font-bold uppercase tracking-wide">
                                <Brain className="w-3.5 h-3.5" />
                                Monitorado por IA
                            </Badge>
                        )}
                    </div>
                </SheetHeader>

                <div className="space-y-6 mt-6 pb-12">
                    {/* -- A.I. Insight Alert (Topo) -- */}
                    {!loadingForecast && forecastData?.interpretation && (
                        <div className="bg-white border rounded-xl p-4 shadow-sm relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-indigo-500 to-purple-500 rounded-l-xl"></div>
                            <div className="flex items-start gap-3 ml-2">
                                <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600 mt-0.5">
                                    <Brain className="w-5 h-5" />
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-900 mb-1">Diagnóstico da Inteligência</h4>
                                    <p className="text-sm text-slate-600 leading-relaxed font-medium">
                                        {forecastData.interpretation}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* -- KPI Dashboard Section -- */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* KPI 1: Saudabilidade */}
                        <div className="bg-white border text-center p-4 rounded-xl shadow-sm hover:shadow-md transition-shadow relative">
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button className="absolute top-2 right-2 text-slate-300 hover:text-slate-500 transition-colors">
                                            <HelpCircle className="h-3.5 w-3.5" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                        <p className="max-w-xs text-[11px] leading-tight">Quantos dias o estoque atual dura considerando a previsão de vendas da IA.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                            <h3 className="text-[11px] uppercase font-bold tracking-widest text-slate-500 mb-2">Cobertura</h3>
                            <div className="flex flex-col items-center justify-center">
                                <div className="text-3xl font-black text-slate-800 tracking-tighter mb-1">
                                    {stockDays}<span className="text-base font-semibold text-slate-400 ml-1">dias</span>
                                </div>
                                <div className="h-1.5 w-3/4 bg-slate-100 rounded-full mt-2 overflow-hidden flex">
                                    <div className="h-full bg-red-400 w-[25%]" />
                                    <div className="h-full bg-emerald-400 w-[50%]" />
                                    <div className="h-full bg-amber-400 w-[25%]" />
                                </div>
                            </div>
                        </div>

                        {/* KPI 2: Tendência */}
                        <div className="bg-white border text-center p-4 rounded-xl shadow-sm hover:shadow-md transition-shadow relative">
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button className="absolute top-2 right-2 text-slate-300 hover:text-slate-500 transition-colors">
                                            <HelpCircle className="h-3.5 w-3.5" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                        <p className="max-w-xs text-[11px] leading-tight">Sugestão algorítmica baseada em Curva ABC e tendências de mercado para manutenção do SKU.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                            <h3 className="text-[11px] uppercase font-bold tracking-widest text-slate-500 mb-2">Decisão de Importação</h3>
                            <div className="flex flex-col items-center justify-center h-full pb-2">
                                <div className={cn("text-xl font-black tracking-tight mb-1", repurchaseColor)}>
                                    {repurchaseRec}
                                </div>
                                <div className="text-xs text-slate-400 font-medium">{repurchaseReason}</div>
                            </div>
                        </div>

                        {/* KPI 3: Action Timing */}
                        <div className="bg-white border text-center p-4 rounded-xl shadow-sm hover:shadow-md transition-shadow flex flex-col items-center justify-center relative">
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <button className="absolute top-2 right-2 text-slate-300 hover:text-slate-500 transition-colors">
                                            <HelpCircle className="h-3.5 w-3.5" />
                                        </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                        <p className="max-w-xs text-[11px] leading-tight">Data ideal para disparar o pedido considerando o tempo de entrega (Lead Time) do fornecedor.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                            <h3 className="text-[11px] uppercase font-bold tracking-widest text-slate-500 mb-2">Timing de Pedido</h3>
                            <div className={cn("inline-flex flex-col justify-center items-center px-4 py-2 mt-1 rounded-lg w-full", orderTimeBg)}>
                                <div className={cn("text-sm", orderTimeColor)}>{orderAction}</div>
                                <div className="text-[10px] text-slate-500 font-semibold mt-1 uppercase opacity-80">Lead Time: 60 Dias</div>
                            </div>
                        </div>
                    </div>

                    {/* -- Main Chart Section -- */}
                    <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
                        <div className="px-5 py-3 border-b bg-slate-50 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 bg-blue-100/50 text-blue-600 rounded-md">
                                    <Activity className="h-4 w-4" />
                                </div>
                                <h3 className="font-bold text-slate-800 tracking-tight text-sm">Cenário de Demanda Projetada</h3>
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <button className="text-slate-300 hover:text-slate-500 transition-colors">
                                                <HelpCircle className="h-3.5 w-3.5" />
                                            </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="right">
                                            <p className="max-w-xs text-[11px] leading-tight">Gráfico que une vendas reais e projeção matemática (Holt-Winters) para os próximos períodos.</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>

                            {/* Horizon Buttons */}
                            {forecastData && (
                                <div className="flex bg-slate-200/50 p-0.5 rounded-md">
                                    {([30, 60, 90] as const).map((h) => (
                                        <button
                                            key={h}
                                            onClick={() => setHorizon(h)}
                                            className={cn(
                                                "px-2.5 py-1 text-[11px] font-bold rounded-sm transition-all shadow-none outline-none",
                                                horizon === h
                                                    ? "bg-white text-blue-600 shadow-sm"
                                                    : "text-slate-500 hover:text-slate-700"
                                            )}
                                        >
                                            {h}D
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="p-2 pt-6 h-[320px]">
                            {loadingForecast ? (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm gap-3">
                                    <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                                    <p className="font-medium animate-pulse">Sincronizando modelo matemático...</p>
                                </div>
                            ) : forecastData ? (
                                <div className="h-full flex flex-col">
                                    <ForecastChart
                                        historical={forecastData.historical}
                                        forecast={forecastData.forecast}
                                        horizon={horizon}
                                        stockoutDate={forecastData.stockout.stockout_date}
                                    />
                                    <div className="flex items-center justify-between px-6 pt-2 pb-2">
                                        <p className="text-[11px] font-bold flex items-center gap-1">
                                            {trendIcon}
                                            <span className={trendColor}>{trendStatus}</span>
                                            <span className="text-slate-400 ml-1 font-medium">{trendSubtext}</span>
                                        </p>
                                        <p className="text-[10px] text-slate-400 font-medium">
                                            Estatística: Holt-Winters (80% Conf.)
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm">
                                    <AlertTriangle className="h-8 w-8 mb-2 opacity-30 text-amber-500" />
                                    <p className="font-medium text-slate-500">Insuficiência de Dados (Mínimo: 14 dias).</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* -- Simulators Section (2 cols) -- */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                        {/* Box 1: Financial Evaluation */}
                        <div className="bg-white border rounded-xl shadow-sm flex flex-col overflow-hidden">
                            <div className="px-5 py-3 border-b flex items-center gap-2 bg-slate-50">
                                <div className="p-1.5 bg-emerald-100/50 text-emerald-600 rounded-md">
                                    <Wallet className="h-4 w-4" />
                                </div>
                                <h3 className="font-bold tracking-tight text-slate-800 text-sm">Avaliação Financeira do Saldo</h3>
                                <TooltipProvider>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <button className="text-slate-300 hover:text-slate-500 transition-colors">
                                                <HelpCircle className="h-3.5 w-3.5" />
                                            </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="right">
                                            <p className="max-w-xs text-[11px] leading-tight">Avaliação honesta do capital imobilizado (Baseado no custo corrigido) e a expectativa de lucro que os produtos na prateleira vão gerar quando vendidos.</p>
                                        </TooltipContent>
                                    </Tooltip>
                                </TooltipProvider>
                            </div>
                            <div className="p-5 flex-1 flex flex-col gap-4">
                                {(product.stock > 0 && product.cost > 0 && product.price > 0) ? (
                                    <>
                                        {/* Capital Imobilizado */}
                                        <div className="flex justify-between items-center py-2 border-b border-slate-100">
                                            <div className="flex flex-col">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Capital Imobilizado</span>
                                                <span className="text-[10px] text-slate-400 font-medium">Investimento já realizado nesta carga</span>
                                            </div>
                                            <span className="font-black text-slate-900 text-sm tracking-tight">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalInvestedCapital)}
                                            </span>
                                        </div>

                                        {/* Lucro Bruto Projetado */}
                                        <div className="flex justify-between items-center py-2 border-b border-slate-100">
                                            <div className="flex flex-col">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Lucro Bruto (Projetado)</span>
                                                <span className="text-[10px] text-slate-400 font-medium">Venda total - Custo</span>
                                            </div>
                                            <span className="font-black text-emerald-600 text-sm tracking-tight flex items-center gap-1">
                                                + {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(projectedGrossProfit)}
                                            </span>
                                        </div>

                                        {/* Margem Bruta */}
                                        <div className="flex justify-between items-center py-2 mt-auto">
                                            <div className="flex flex-col">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Margem (Mockup)</span>
                                                <span className="text-[10px] text-slate-400 font-medium">No varejo / Atacado</span>
                                            </div>
                                            <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-xs shadow-sm">
                                                {grossMarginPct.toFixed(1)}%
                                            </span>
                                        </div>
                                    </>
                                ) : (product.stock === 0) ? (
                                    <div className="bg-slate-50 border border-slate-200 border-dashed rounded-lg p-3 text-center flex items-center justify-center flex-1 h-full">
                                        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                                            NENHUM VALOR IMOBILIZADO: ESTOQUE ZERADO
                                        </p>
                                    </div>
                                ) : (
                                    <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 text-center flex items-center justify-center flex-1 h-full">
                                        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700 font-mono">
                                            ⚠ CUSTO OU PREÇO NÃO IDENTIFICADO
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Simulator 2: Pricing */}
                        <div className="bg-white border rounded-xl shadow-sm flex flex-col overflow-hidden">
                            <div className="px-5 py-3 border-b flex items-center justify-between bg-slate-50">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-fuchsia-100/50 text-fuchsia-600 rounded-md">
                                        <TrendingUp className="h-4 w-4" />
                                    </div>
                                    <h3 className="font-bold tracking-tight text-slate-800 text-sm">Simulador de Elasticidade</h3>
                                    <TooltipProvider>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <button className="text-slate-300 hover:text-slate-500 transition-colors">
                                                    <HelpCircle className="h-3.5 w-3.5" />
                                                </button>
                                            </TooltipTrigger>
                                            <TooltipContent side="right">
                                                <p className="max-w-xs text-[11px] leading-tight">Simula como a variação de preço afeta o volume de vendas e o faturamento diário estimado.</p>
                                            </TooltipContent>
                                        </Tooltip>
                                    </TooltipProvider>
                                </div>
                                <div className={cn("text-xs font-black shadow-sm px-2 py-0.5 rounded-full border", priceAdjustment > 0 ? "bg-red-50 text-red-600 border-red-200" : priceAdjustment < 0 ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-slate-100 text-slate-500 border-slate-200")}>
                                    {priceAdjustment > 0 ? '+' : ''}{priceAdjustment}%
                                </div>
                            </div>
                            <div className="p-5 flex-1 flex flex-col gap-4">
                                {product.price > 0 ? (
                                    <>
                                        <div className="bg-slate-50/50 p-3 rounded-lg border border-slate-100">
                                            <Slider
                                                value={[priceAdjustment]}
                                                onValueChange={(vals) => setPriceAdjustment(vals[0])}
                                                min={-50}
                                                max={50}
                                                step={5}
                                                className="py-1 cursor-ew-resize"
                                            />
                                            <div className="flex justify-between mt-2.5 px-0.5">
                                                <span className="text-[10px] font-bold uppercase text-slate-400">-50% MARGEM</span>
                                                <span className="text-[10px] font-bold uppercase text-slate-400">+50% PREÇO</span>
                                            </div>
                                        </div>
                                        <div className="flex-1 mt-auto">
                                            <div className="flex justify-between items-center bg-white p-2">
                                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Novo Preço</span>
                                                <span className="font-black text-slate-900 border-b-2 border-slate-900 leading-tight">
                                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(newPrice)}
                                                </span>
                                            </div>
                                            <div className="flex justify-between items-center p-2 rounded bg-slate-50/80">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Receita Média/Dia</span>
                                                <div className="flex flex-col items-end">
                                                    <span className={cn("text-base font-black flex items-center gap-1", isPositive ? "text-emerald-600" : "text-red-500")}>
                                                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(projectedRevenue)}
                                                    </span>
                                                    <span className="text-[10px] uppercase font-bold text-slate-400 line-through">De: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(currentRevenue)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 text-center flex items-center justify-center flex-1 h-full">
                                        <p className="text-xs font-bold uppercase tracking-widest text-amber-700 font-mono">
                                            ⚠ Preço Venda 0
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>
                </div>
            </SheetContent>
        </Sheet>
    )
}
