'use client'

import { useSalesForecast } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Calendar, CheckCircle2, HelpCircle, Loader2, Package, Target, TrendingUp } from "lucide-react"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { InsightsList } from "./InsightsList"
import { cn } from "@/lib/utils"

interface SmartGoalWidgetProps {
    className?: string
}

export function SmartGoalWidget({ className }: SmartGoalWidgetProps) {
    const { data, isLoading, error } = useSalesForecast()

    if (isLoading) {
        return (
            <Card className={cn("bg-white border border-slate-200 rounded-xl shadow-sm flex items-center justify-center min-h-[300px]", className)}>
                <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
            </Card>
        )
    }

    if (error || !data) return null

    const summary = data.summary
    const monthName = summary?.month_name || ""
    const daysRemaining = summary?.days_remaining || 0

    // Receita
    const realizedRevenue = summary?.realized_revenue || 0
    const projectedRevenue = summary?.projected_revenue || 0
    const predictedRevenueRemainder = summary?.predicted_revenue_remainder || 0
    const targetRevenue = summary?.target_revenue || 0

    // Volume (itens)
    const realizedItems = summary?.realized_items || 0
    const projectedItems = summary?.projected_items || 0
    const predictedItemsRemainder = summary?.predicted_items_remainder || 0
    const targetItems = summary?.target_items || 0

    // Accuracy
    const accuracy = summary?.accuracy
    const revAccuracy = accuracy?.revenue_accuracy_pct
    const itemAccuracy = accuracy?.items_accuracy_pct

    // Recorde do mês
    const bestMonthRevenue = summary?.best_month_revenue || 0
    const bestMonthYear = summary?.best_month_year
    const exceedsRecord = bestMonthRevenue > 0 && projectedRevenue > bestMonthRevenue

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
    }

    const formatNumber = (value: number) => {
        return new Intl.NumberFormat('pt-BR').format(value)
    }

    return (
        <Card className={cn("bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden", className)}>
            <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
                            <Calendar className="h-5 w-5 text-indigo-500" />
                            Gestão de Metas: {monthName}
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                                    </TooltipTrigger>
                                    <TooltipContent side="bottom" className="max-w-xs text-sm">
                                        <p>
                                            Resume sua meta mensal vs. projeção de fechamento. Mostra faturamento, volume e a
                                            precisão da IA para cada métrica.
                                        </p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        </CardTitle>
                        <CardDescription className="mt-1 text-slate-500">
                            Comparativo entre Meta Ativa e Projeção de Fechamento.
                        </CardDescription>
                    </div>
                    {daysRemaining > 0 && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                            <span>{daysRemaining} dias restantes</span>
                        </div>
                    )}
                </div>
            </CardHeader>

            <CardContent className="space-y-6">
                {/* Layout lado a lado: Receita e Volume */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Coluna Receita */}
                    <div className="space-y-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-slate-600">
                                <TrendingUp className="h-4 w-4" />
                                <span className="text-xs font-semibold uppercase tracking-wider">Receita (Projeção)</span>
                            </div>
                            {targetRevenue > 0 && (
                                <Badge variant="outline" className="text-[10px] uppercase font-bold bg-white">
                                    Meta: {formatCurrency(targetRevenue)}
                                </Badge>
                            )}
                        </div>
                        
                        <div className="space-y-3">
                            <div>
                                <p className="text-3xl font-bold text-slate-900">
                                    {formatCurrency(projectedRevenue)}
                                </p>
                                <div className="flex items-center justify-between">
                                    <p className="text-xs text-slate-500 flex items-center gap-1">
                                        <span className="inline-block w-2 h-2 rounded-full bg-indigo-500"></span>
                                        Expectativa de fechamento
                                    </p>
                                    {revAccuracy !== null && revAccuracy !== undefined && (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <div className="flex items-center gap-1 cursor-help">
                                                        <CheckCircle2 className={cn(
                                                            "h-3 w-3",
                                                            revAccuracy > 90 ? "text-emerald-500" : revAccuracy > 70 ? "text-amber-500" : "text-slate-400"
                                                        )} />
                                                        <span className="text-[10px] font-bold text-slate-400">
                                                            {revAccuracy.toFixed(0)}% ACURÁCIA
                                                        </span>
                                                    </div>
                                                </TooltipTrigger>
                                                <TooltipContent className="bg-slate-900 text-white border-none text-[10px] p-2 max-w-[200px]">
                                                    <p>Precisão da IA baseada nos últimos {accuracy?.days_evaluated} dias de vendas reais vs. previstas.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )}
                                </div>
                            </div>

                            {targetRevenue > 0 && (
                                <div className="space-y-1">
                                    <Progress 
                                        value={Math.min(100, (projectedRevenue / targetRevenue) * 100)} 
                                        className="h-2 bg-slate-200"
                                    />
                                    <div className="flex justify-between text-[10px] font-bold">
                                        <span className={projectedRevenue >= targetRevenue ? "text-emerald-600" : "text-slate-500"}>
                                            {((projectedRevenue / targetRevenue) * 100).toFixed(1)}% DA META
                                        </span>
                                        {projectedRevenue >= targetRevenue && (
                                            <span className="text-emerald-600">META ALCANÇADA!</span>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                            <div>
                                <p className="text-xs text-slate-500 mb-1">Realizado</p>
                                <p className="text-lg font-semibold text-slate-900">
                                    {formatCurrency(realizedRevenue)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 mb-1">Tendência</p>
                                <p className="text-lg font-semibold text-indigo-600">
                                    +{formatCurrency(predictedRevenueRemainder)}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Coluna Volume */}
                    <div className="space-y-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-slate-600">
                                <Package className="h-4 w-4" />
                                <span className="text-xs font-semibold uppercase tracking-wider">Volume (Projeção)</span>
                            </div>
                            {targetItems > 0 && (
                                <Badge variant="outline" className="text-[10px] uppercase font-bold bg-white">
                                    Meta: {formatNumber(targetItems)} un
                                </Badge>
                            )}
                        </div>
                        
                        <div className="space-y-3">
                            <div>
                                <p className="text-3xl font-bold text-slate-900">
                                    {formatNumber(projectedItems)}
                                </p>
                                <div className="flex items-center justify-between">
                                    <p className="text-xs text-slate-500 flex items-center gap-1">
                                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-500"></span>
                                        Expectativa de fechamento
                                    </p>
                                    {itemAccuracy !== null && itemAccuracy !== undefined && (
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <div className="flex items-center gap-1 cursor-help">
                                                        <CheckCircle2 className={cn(
                                                            "h-3 w-3",
                                                            itemAccuracy > 90 ? "text-emerald-500" : itemAccuracy > 70 ? "text-amber-500" : "text-slate-400"
                                                        )} />
                                                        <span className="text-[10px] font-bold text-slate-400">
                                                            {itemAccuracy.toFixed(0)}% ACURÁCIA
                                                        </span>
                                                    </div>
                                                </TooltipTrigger>
                                                <TooltipContent className="bg-slate-900 text-white border-none text-[10px] p-2 max-w-[200px]">
                                                    <p>Precisão da IA baseada nos últimos {accuracy?.days_evaluated} dias de vendas reais vs. previstas.</p>
                                                </TooltipContent>
                                            </Tooltip>
                                        </TooltipProvider>
                                    )}
                                </div>
                            </div>

                            {targetItems > 0 && (
                                <div className="space-y-1">
                                    <Progress 
                                        value={Math.min(100, (projectedItems / targetItems) * 100)} 
                                        className="h-2 bg-slate-200"
                                    />
                                    <div className="flex justify-between text-[10px] font-bold">
                                        <span className={projectedItems >= targetItems ? "text-emerald-600" : "text-slate-500"}>
                                            {((projectedItems / targetItems) * 100).toFixed(1)}% DA META
                                        </span>
                                        {projectedItems >= targetItems && (
                                            <span className="text-emerald-600">META ALCANÇADA!</span>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                            <div>
                                <p className="text-xs text-slate-500 mb-1">Realizado</p>
                                <p className="text-lg font-semibold text-slate-900">
                                    {formatNumber(realizedItems)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 mb-1">Tendência</p>
                                <p className="text-lg font-semibold text-emerald-600">
                                    +{formatNumber(predictedItemsRemainder)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Recorde do mês */}
                <div className="flex items-center justify-between py-3 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Recorde {monthName}
                        </span>
                        <span className="text-sm text-slate-900 font-medium">
                            {bestMonthRevenue
                                ? `${formatCurrency(bestMonthRevenue)}${bestMonthYear ? ` (${bestMonthYear})` : ''}`
                                : "Sem histórico"}
                        </span>
                    </div>
                    
                    {exceedsRecord && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-xs font-semibold">
                            <TrendingUp className="h-3 w-3" />
                            Acima do recorde
                        </div>
                    )}
                </div>

                {/* Insights */}
                <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Insights da IA</p>
                    <InsightsList insights={data.insights} />
                </div>
            </CardContent>
        </Card>
    )
}
