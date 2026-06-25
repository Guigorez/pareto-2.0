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
        if (isOpen && product?.sku) {
            setLoadingForecast(true)
            forecastApi.getSku(product.sku)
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
    }, [isOpen, product?.sku])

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
            <SheetContent className="w-full sm:max-w-[600px] overflow-y-auto px-8 py-8 border-l border-slate-200 shadow-xl bg-white text-slate-900">
                <SheetHeader className="pb-6 border-b border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200 px-2 py-0.5 text-[10px] uppercase font-bold tracking-widest">
                            Curva {product.abc}
                        </Badge>
                        <div className="flex items-center gap-2">
                            {product.stock === 0 ? (
                                <Badge variant="secondary" className="bg-red-50 text-red-600 border-none font-bold uppercase tracking-widest text-[10px]">Ruptura Total</Badge>
                            ) : stockDays < 30 ? (
                                <Badge variant="secondary" className="bg-red-50 text-red-600 border-none font-bold uppercase tracking-widest text-[10px]">Estoque Crítico</Badge>
                            ) : stockDays > 90 ? (
                                <Badge variant="secondary" className="bg-amber-50 text-amber-600 border-none font-bold uppercase tracking-widest text-[10px]">Excesso</Badge>
                            ) : (
                                <Badge variant="secondary" className="bg-emerald-50 text-emerald-600 border-none font-bold uppercase tracking-widest text-[10px]">Saudável</Badge>
                            )}
                            {hasAiTrend && (
                                <Badge variant="secondary" className="bg-indigo-50 text-indigo-600 border-none font-bold uppercase tracking-widest text-[10px] gap-1 flex items-center">
                                    Monitorado
                                </Badge>
                            )}
                        </div>
                    </div>
                    <SheetTitle className="text-2xl font-bold tracking-tight text-slate-900">
                        {product.name}
                    </SheetTitle>
                    <SheetDescription className="text-sm mt-1">
                        <span className="font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded text-xs mr-2 border border-slate-200">{product.sku}</span>
                    </SheetDescription>
                </SheetHeader>

                <div className="space-y-8 mt-8 pb-12">
                    {/* -- A.I. Insight Alert (Topo) -- */}
                    {!loadingForecast && forecastData?.interpretation && (
                        <div>
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-3 flex items-center gap-2">
                                <Brain className="w-3.5 h-3.5 text-blue-500" />
                                Diagnóstico da Inteligência
                            </h4>
                            <p className="text-sm text-slate-700 leading-relaxed font-sans">
                                {forecastData.interpretation}
                            </p>
                        </div>
                    )}

                    {/* KPIs - Minimal List */}
                    <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Estoque Atual</p>
                            <p className="text-2xl font-bold text-slate-900 tabular-nums font-mono">
                                {product.stock} <span className="text-sm font-normal text-slate-400 font-sans">un</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Cobertura</p>
                            <p className="text-2xl font-bold text-emerald-600 tabular-nums font-mono">
                                {stockDays} <span className="text-sm font-normal text-slate-400 font-sans">dias</span>
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Decisão Sugerida</p>
                            <p className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1.5 font-sans">
                                {repurchaseRec}
                            </p>
                            <p className="text-[10px] font-normal text-slate-500 mt-1 font-sans">{repurchaseReason}</p>
                        </div>
                        <div>
                            <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Timing do Pedido</p>
                            <p className={cn("text-sm font-bold mt-1 font-sans", daysUntilOrder <= 0 ? "text-red-600" : daysUntilOrder < 15 ? "text-amber-600" : "text-blue-600")}>
                                {orderAction}
                            </p>
                            <p className="text-[10px] font-normal text-slate-500 mt-1 font-sans">Gatilho: {criticalOrderPoint} dias</p>
                        </div>
                    </div>

                    {/* Chart Area */}
                    <div className="pt-6 border-t border-slate-100">
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 flex items-center gap-2">
                                <Activity className="w-3.5 h-3.5" />
                                Projeção de Demanda
                            </h4>
                            
                            {/* Horizon Buttons */}
                            {forecastData && (
                                <div className="flex bg-slate-100 border border-slate-200 p-0.5 rounded-md">
                                    {([30, 60, 90] as const).map((h) => (
                                        <button
                                            key={h}
                                            onClick={() => setHorizon(h)}
                                            className={cn(
                                                "px-2 py-0.5 text-[10px] font-bold rounded-sm transition-all shadow-none outline-none font-mono",
                                                horizon === h
                                                    ? "bg-white text-slate-800 shadow-sm"
                                                    : "text-slate-400 hover:text-slate-600"
                                            )}
                                        >
                                            {h}D
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        
                        <div className="h-56 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-center relative overflow-hidden">
                            {loadingForecast ? (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm gap-3 relative z-10">
                                    <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                                    <p className="font-medium animate-pulse font-sans">Sincronizando modelo...</p>
                                </div>
                            ) : forecastData ? (
                                <div className="h-full w-full flex flex-col relative z-10">
                                    <div className="flex-1 p-2">
                                        <ForecastChart
                                            historical={forecastData.historical}
                                            forecast={forecastData.forecast}
                                            horizon={horizon}
                                            stockoutDate={forecastData.stockout.stockout_date}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between px-4 py-2 border-t border-slate-200 bg-white/50">
                                        <p className="text-[10px] font-bold flex items-center gap-1">
                                            {trendIcon}
                                            <span className={trendColor.replace('text-emerald-700', 'text-emerald-600').replace('text-red-700', 'text-red-600').replace('text-[#4ade80]', 'text-emerald-600').replace('text-red-400', 'text-red-600')}>{trendStatus}</span>
                                            <span className="text-slate-500 ml-1 font-medium font-sans">{trendSubtext}</span>
                                        </p>
                                        <p className="text-[10px] text-slate-400 font-medium font-sans">
                                            Holt-Winters (80% Conf.)
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm relative z-10">
                                    <AlertTriangle className="h-8 w-8 mb-2 opacity-30 text-amber-500" />
                                    <p className="font-medium text-slate-500 font-sans">Insuficiência de Dados (Mínimo: 14 dias).</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    )
}
