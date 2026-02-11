'use client'

import { useSalesForecast } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tooltip as HelpTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { HelpCircle, Loader2, TrendingUp } from "lucide-react"
import { Area, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from "recharts"
import { parseISO, getDate, format, startOfMonth, endOfMonth, addDays, isBefore, isEqual } from "date-fns"
import { ptBR } from "date-fns/locale"

export function SalesForecastChart() {
    const { data, isLoading, error } = useSalesForecast()

    if (isLoading) {
        return (
            <div className="flex h-[350px] items-center justify-center border rounded-lg bg-white/50">
                <Loader2 className="h-8 w-8 text-emerald-600" />
            </div>
        )
    }

    if (error || !data) return null

    // Filtro dinâmico para o mês atual
    const now = new Date();
    const targetMonth = now.getMonth();
    const targetYear = now.getFullYear();
    const monthStart = startOfMonth(now)
    const monthEnd = endOfMonth(now)
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    const filterTargetMonth = (item: any) => {
        const d = parseISO(item.date);
        return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    };


    // Consolidar dados por data para evitar duplicatas no eixo X
    const dataMap = new Map();

    // 1. Processar Histórico (Realizado)
    (data.history || []).filter(filterTargetMonth).forEach((item: any) => {
        const dateKey = item.date;
        if (!dataMap.has(dateKey)) {
            dataMap.set(dateKey, {
                day: getDate(parseISO(dateKey)),
                date: dateKey,
                realizado: null,
                previsao: null,
                realizado_itens: null,
                previsao_itens: null,
                lower: null,
                upper: null
            });
        }
        const entry = dataMap.get(dateKey);
        entry.realizado = item.value;
        entry.realizado_itens = item.items ?? null;
    });

    // 2. Processar Previsão
    (data.forecast || []).filter(filterTargetMonth).forEach((item: any) => {
        const dateKey = item.date;
        if (!dataMap.has(dateKey)) {
            dataMap.set(dateKey, {
                day: getDate(parseISO(dateKey)),
                date: dateKey,
                realizado: null,
                previsao: null,
                realizado_itens: null,
                previsao_itens: null,
                lower: null,
                upper: null
            });
        }
        const entry = dataMap.get(dateKey);
        entry.previsao = item.value;
        entry.previsao_itens = item.items ?? null;
        entry.lower = item.lower;
        entry.upper = item.upper;
    });

    // 3. Garantir todos os dias do mes
    for (let current = monthStart; current <= monthEnd; current = addDays(current, 1)) {
        const dateKey = format(current, 'yyyy-MM-dd')
        if (!dataMap.has(dateKey)) {
            dataMap.set(dateKey, {
                day: getDate(current),
                date: dateKey,
                realizado: null,
                previsao: null,
                realizado_itens: null,
                previsao_itens: null,
                lower: null,
                upper: null
            })
        }
    }

    // 4. Preencher dias passados sem venda com zero
    dataMap.forEach((entry: any) => {
        const entryDate = parseISO(entry.date)
        const isPastOrToday = isBefore(entryDate, todayDate) || isEqual(entryDate, todayDate)
        if (isPastOrToday && entry.realizado == null) {
            entry.realizado = 0
            entry.realizado_itens = 0
        }
    })

    // 5. Converter para array e ordenar
    const combinedData = Array.from(dataMap.values())
        .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const today = new Date().getDate()
    const bestMonthRevenue = data.summary?.best_month_revenue || 0
    const bestMonthYear = data.summary?.best_month_year
    const monthName = data.summary?.month_name || format(now, 'MMM', { locale: ptBR })
    const showRecord = bestMonthRevenue > 0

    return (
        <Card className="border-0 shadow-sm w-full dark:bg-slate-900/50">
            <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                    <div>
                        <CardTitle className="text-lg flex items-center gap-2 text-slate-900 dark:text-slate-100">
                            <TrendingUp className="h-5 w-5 text-primary" />
                            Tendência de Vendas (Diária)
                            <TooltipProvider>
                                <HelpTooltip>
                                    <TooltipTrigger asChild>
                                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                                    </TooltipTrigger>
                                    <TooltipContent side="bottom" className="max-w-xs text-sm">
                                        <p>
                                            Previsão de faturamento e volume usando Holt-Winters. Linha sólida mostra dados
                                            reais, linha tracejada mostra a projeção até o fim do mês. A precisão é recalculada
                                            diariamente conforme novos dados chegam.
                                        </p>
                                    </TooltipContent>
                                </HelpTooltip>
                            </TooltipProvider>
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Linha Sólida: Realizado | Linha Tracejada: Previsão baseada em histórico
                        </CardDescription>
                    </div>
                    {((data.summary?.accuracy?.revenue_accuracy_pct !== null && data.summary?.accuracy?.revenue_accuracy_pct !== undefined) || 
                     (data.summary?.accuracy?.items_accuracy_pct !== null && data.summary?.accuracy?.items_accuracy_pct !== undefined)) && (
                        <div className="flex flex-col items-end gap-2">
                            <div className="flex items-center gap-2">
                                {/* Badge Receita */}
                                {data.summary?.accuracy?.revenue_accuracy_pct !== null && data.summary?.accuracy?.revenue_accuracy_pct !== undefined && (
                                    <div className={cn(
                                        "px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5",
                                        data.summary.accuracy.revenue_accuracy_pct >= 90 ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400" :
                                        data.summary.accuracy.revenue_accuracy_pct >= 75 ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" :
                                        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                    )}>
                                        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></span>
                                        Receita: {data.summary.accuracy.revenue_accuracy_pct.toFixed(1)}%
                                    </div>
                                )}
                                
                                {/* Badge Volume */}
                                {data.summary?.accuracy?.items_accuracy_pct !== null && data.summary?.accuracy?.items_accuracy_pct !== undefined && (
                                    <div className={cn(
                                        "px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5",
                                        data.summary.accuracy.items_accuracy_pct >= 90 ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" :
                                        data.summary.accuracy.items_accuracy_pct >= 75 ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" :
                                        "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                    )}>
                                        <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></span>
                                        Volume: {data.summary.accuracy.items_accuracy_pct.toFixed(1)}%
                                    </div>
                                )}
                            </div>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                {data.summary.accuracy.days_evaluated} dias avaliados
                            </span>
                        </div>
                    )}
                </div>
            </CardHeader>
            <CardContent className="pl-0">
                <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={combinedData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorPrevisao" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.1} />
                                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" className="dark:opacity-10" />
                            <XAxis
                                dataKey="day"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tick={{ fontSize: 11, fill: '#64748b', fontWeight: 500 }}
                                interval={1}
                                tickFormatter={(val) => String(val).padStart(2, '0')}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tick={{ fontSize: 11, fill: '#64748b' }}
                                tickFormatter={(val) => `R$ ${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}`}
                            />
                            <YAxis
                                yAxisId="items"
                                orientation="right"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tick={{ fontSize: 11, fill: '#f97316' }}
                                tickFormatter={(val) => `${val}`}
                            />
                            <Tooltip
                                content={({ active, payload, label }) => {
                                    if (!active || !payload || payload.length === 0) return null;
                                    
                                    const data = payload[0]?.payload;
                                    if (!data) return null;
                                    
                                    const formatCurrency = (val: number | null) => 
                                        val != null ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val) : '—';
                                    const formatNumber = (val: number | null) => 
                                        val != null ? new Intl.NumberFormat('pt-BR').format(val) + ' itens' : '—';
                                    
                                    return (
                                        <div className="bg-white/95 dark:bg-slate-800/95 rounded-xl shadow-lg border-0 p-3 min-w-[200px]">
                                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2 pb-2 border-b border-slate-200 dark:border-slate-600">
                                                Dia {String(label).padStart(2, '0')} de {format(now, 'MMMM', { locale: ptBR })}
                                            </p>
                                            
                                            {/* Receita */}
                                            <div className="mb-2">
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">Receita</p>
                                                <div className="flex items-center justify-between gap-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                                                        <span className="text-xs text-slate-600 dark:text-slate-300">Real</span>
                                                    </div>
                                                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(data.realizado)}</span>
                                                </div>
                                                <div className="flex items-center justify-between gap-4 mt-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-300 border border-dashed border-indigo-500"></span>
                                                        <span className="text-xs text-slate-600 dark:text-slate-300">Prevista</span>
                                                    </div>
                                                    <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{formatCurrency(data.previsao)}</span>
                                                </div>
                                            </div>
                                            
                                            {/* Volume */}
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">Volume</p>
                                                <div className="flex items-center justify-between gap-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
                                                        <span className="text-xs text-slate-600 dark:text-slate-300">Real</span>
                                                    </div>
                                                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{formatNumber(data.realizado_itens)}</span>
                                                </div>
                                                <div className="flex items-center justify-between gap-4 mt-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="w-2.5 h-2.5 rounded-full bg-orange-300 border border-dashed border-orange-500"></span>
                                                        <span className="text-xs text-slate-600 dark:text-slate-300">Previsto</span>
                                                    </div>
                                                    <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{formatNumber(data.previsao_itens)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }}
                            />

                            {/* Área de Previsão */}
                            <Area
                                type="monotone"
                                dataKey="previsao"
                                stroke="transparent"
                                fill="url(#colorPrevisao)"
                                name="previsao_area"
                            />

                            {/* Linha de Previsão */}
                            <Line
                                type="monotone"
                                dataKey="previsao"
                                stroke="#6366F1"
                                strokeWidth={2}
                                strokeDasharray="5 5"
                                dot={false}
                                activeDot={{ r: 4 }}
                                name="previsao"
                            />

                            <Line
                                type="monotone"
                                dataKey="previsao_itens"
                                yAxisId="items"
                                stroke="#f97316"
                                strokeWidth={2}
                                strokeDasharray="6 4"
                                dot={false}
                                activeDot={{ r: 4 }}
                                name="previsao_itens"
                            />

                            {/* Linha de Realizado */}
                            <Line
                                type="monotone"
                                dataKey="realizado"
                                stroke="#6366F1"
                                strokeWidth={3}
                                dot={{ r: 4, fill: "#6366F1", strokeWidth: 2, stroke: "#fff" }}
                                activeDot={{ r: 6, strokeWidth: 0 }}
                                name="realizado"
                            />

                            <Line
                                type="monotone"
                                dataKey="realizado_itens"
                                yAxisId="items"
                                stroke="#f97316"
                                strokeWidth={3}
                                dot={{ r: 3, fill: "#f97316", strokeWidth: 2, stroke: "#fff" }}
                                activeDot={{ r: 5, strokeWidth: 0 }}
                                name="realizado_itens"
                            />

                            {/* Linha de Hoje */}
                            {now.getMonth() === targetMonth && now.getFullYear() === targetYear && (
                                <ReferenceLine x={today} stroke="#ef4444" strokeDasharray="3 3" label={{ position: 'top', value: 'Hoje', fill: '#ef4444', fontSize: 11, fontWeight: 'bold' }} />
                            )}

                            {/* Linha de Recorde do Mês */}
                            {showRecord && (
                                <ReferenceLine
                                    y={bestMonthRevenue}
                                    stroke="#f59e0b"
                                    strokeDasharray="4 4"
                                    label={{
                                        position: 'top',
                                        value: `Recorde ${monthName}${bestMonthYear ? `/${bestMonthYear}` : ''}`,
                                        fill: '#f59e0b',
                                        fontSize: 11,
                                        fontWeight: 'bold'
                                    }}
                                />
                            )}
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    )
}
