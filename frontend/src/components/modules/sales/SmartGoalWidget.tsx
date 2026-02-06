'use client'

import { useSalesForecast } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Calendar, Loader2, Target, TrendingUp } from "lucide-react"
import { InsightsList } from "./InsightsList"
import { cn } from "@/lib/utils"

interface SmartGoalWidgetProps {
    className?: string
}

export function SmartGoalWidget({ className }: SmartGoalWidgetProps) {
    const { data, isLoading, error } = useSalesForecast()

    if (isLoading) {
        return (
            <Card className={cn("bg-slate-900 text-white border-0 shadow-xl flex items-center justify-center min-h-[300px]", className)}>
                <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
            </Card>
        )
    }

    if (error || !data) return null

    const summary = data.summary
    const realized = summary?.realized_feb || 0
    const projected = summary?.month_total_projected || 0
    const target = summary?.target_month || 100000
    const progress = Math.min((realized / target) * 100, 100)
    const projectedProgress = Math.min((projected / target) * 100, 100)

    return (
        <Card className={cn("bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 text-white border-0 shadow-2xl overflow-hidden relative", className)}>
            {/* Background Decoration */}
            <div className="absolute top-0 right-0 p-8 opacity-10">
                <Target className="h-32 w-32 rotate-12" />
            </div>

            <CardHeader className="relative z-10">
                <CardTitle className="flex items-center gap-2 text-xl font-semibold text-slate-100">
                    <Calendar className="h-6 w-6 text-indigo-400" />
                    Fechamento de Fevereiro
                </CardTitle>
                <CardDescription className="text-slate-400">
                    Projeção inteligente baseada no ritmo atual
                </CardDescription>
            </CardHeader>

            <CardContent className="relative z-10 space-y-8">
                <div>
                    <div className="flex items-end gap-3 mb-2">
                        <p className="text-4xl font-bold text-indigo-400 tracking-tight">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(projected)}
                        </p>
                        <div className="flex items-center gap-1 text-sm bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full mb-1.5 font-medium">
                            <TrendingUp className="h-3 w-3" />
                            Previsão
                        </div>
                    </div>

                    {/* Barra de Progresso Dupla */}
                    <div className="space-y-1.5">
                        <div className="h-3 w-full bg-slate-800 rounded-full overflow-hidden relative">
                            {/* Projeção (Barra mais clara) */}
                            <div
                                className="absolute h-full bg-indigo-500/30 transition-all duration-1000 ease-out"
                                style={{ width: `${projectedProgress}%` }}
                            />
                            {/* Realizado (Barra sólida) */}
                            <div
                                className="absolute h-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)] transition-all duration-1000 ease-out"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        <div className="flex justify-between text-[10px] uppercase tracking-wider font-bold text-slate-500">
                            <span>Realizado: {progress.toFixed(1)}%</span>
                            <span>Meta: R$ {new Intl.NumberFormat('pt-BR').format(target)}</span>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-800/50">
                    <div className="space-y-1">
                        <p className="text-xs text-slate-500 uppercase font-bold tracking-widest">Já Realizado</p>
                        <p className="text-lg font-semibold text-white">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(realized)}
                        </p>
                    </div>
                    <div className="space-y-1">
                        <p className="text-xs text-slate-500 uppercase font-bold tracking-widest">Falta Vender</p>
                        <p className="text-lg font-semibold text-sky-400">
                            +{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(summary?.predicted_remainder || 0)}
                        </p>
                    </div>
                </div>

                {/* Insights Inteligentes integrados */}
                <div className="space-y-3">
                    <p className="text-xs text-slate-500 uppercase font-bold tracking-widest">Insights da IA</p>
                    <InsightsList insights={data.insights} />
                </div>
            </CardContent>
        </Card>
    )
}
