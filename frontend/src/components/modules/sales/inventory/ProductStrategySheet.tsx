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


    // --- 2. Financial Assessment Logic (Replaces Import Simulator) ---
    // (Inputs Removidos - Agora a tela é apenas de Avaliação Honesta)

    // --- 3. Forecast State ---
    const [forecastData, setForecastData] = useState<SkuForecast | null>(null)
    const [loadingForecast, setLoadingForecast] = useState(false)
    const [horizon, setHorizon] = useState<30 | 60 | 90>(30)

    useEffect(() => {
        let mounted = true
        if (isOpen && product?.id) {
            setLoadingForecast(true)
            forecastApi.getSku(product.id)
                .then(data => {
                    if (mounted) setForecastData(data)
                })
                .catch(err => {
                    if ((err as any)?.response?.status !== 404) {
                        console.error('Failed to load forecast', err)
                    }
                    if (mounted) setForecastData(null)
                })
                .finally(() => {
                    if (mounted) setLoadingForecast(false)
                })
        } else {
            setForecastData(null)
        }
        return () => { mounted = false }
    }, [isOpen, product?.id])

    if (!product) return null




    // Use Holt-Winters forecast for stockout days if available, otherwise fallback to simple daily average
    const stockDays = forecastData?.stockout?.days_until_stockout ?? Math.round(product.stock / (product.dailySales || 1))

    let markerPosition = 0;
    if (stockDays <= 30) {
        markerPosition = (stockDays / 30) * 25;
    } else if (stockDays <= 90) {
        markerPosition = 25 + ((stockDays - 30) / 60) * 50;
    } else {
        markerPosition = 75 + (Math.min(stockDays - 90, 30) / 30) * 25;
    }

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

    const importLeadTime = 60
    const safetyStockDays = 30
    const criticalOrderPoint = importLeadTime + safetyStockDays // 90 dias

    // O crescimento semanal (micro-tendência) ainda é útil, mas não pode ser o único fator decisivo
    const recentWeekSales = (product.trend || []).slice(-7).reduce((a, b) => a + b, 0);
    const previousWeekSales = (product.trend || []).slice(-14, -7).reduce((a, b) => a + b, 0);
    const isGrowth = recentWeekSales > previousWeekSales;

    if (product.abc === 'A' || product.abc === 'B') {
        if (stockDays <= criticalOrderPoint) {
            // Se a cobertura de estoque estiver perigosamente perto do tempo de importação + margem de segurança
            repurchaseRec = "Importar Urgente"
            repurchaseColor = "text-red-600"
            repurchaseReason = "Cobertura próxima ao tempo de reposição"
        } else if (stockDays > 180) {
            // Excesso crônico de estoque, mesmo sendo Curva A
            repurchaseRec = "Segurar Compras"
            repurchaseColor = "text-amber-600"
            repurchaseReason = "Excesso de cobertura (Risco de capital parado)"
        } else {
            // Estoque saudável (> 90 e < 180). Vamos olhar a tendência.
            repurchaseRec = "Importar Normal"
            repurchaseColor = "text-emerald-600"
            repurchaseReason = "Produto campeão em ritmo de giro saudável"
        }
    } else {
        // Curva C
        if (stockDays > 120 && !isGrowth) {
            repurchaseRec = "Descontinuar"
            repurchaseColor = "text-slate-500"
            repurchaseReason = "Baixa relevância e estoque encalhado"
        } else if (stockDays <= importLeadTime) {
            repurchaseRec = "Revisar"
            repurchaseColor = "text-amber-600"
            repurchaseReason = "Estoque baixo, mas relevância é nível C"
        }
    }

    const daysUntilOrder = Math.floor(stockDays - criticalOrderPoint)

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
                                <div className="relative w-3/4 mt-2">
                                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                                        <div className="h-full bg-red-400 w-[25%]" />
                                        <div className="h-full bg-emerald-400 w-[50%]" />
                                        <div className="h-full bg-amber-400 w-[25%]" />
                                    </div>
                                    <div 
                                        className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full border-2 border-slate-800 shadow-sm transition-all duration-500" 
                                        style={{ left: `calc(${markerPosition}% - 6px)` }}
                                    />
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
                                <div className="text-[10px] text-slate-500 font-semibold mt-1 uppercase opacity-80">Gatilho: {criticalOrderPoint} dias</div>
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
                </div>
            </SheetContent>
        </Sheet>
    )
}
