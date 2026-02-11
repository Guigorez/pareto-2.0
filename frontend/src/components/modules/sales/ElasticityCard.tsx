'use client'

import { useState } from "react"
import { useSalesElasticityByWeeks } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tooltip as HelpTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { HelpCircle, LineChart, TrendingUp } from "lucide-react"
import { Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ComposedChart } from "recharts"
import { format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"

export function ElasticityCard() {
    const [weeks, setWeeks] = useState(8)
    const { data, isLoading } = useSalesElasticityByWeeks(weeks)

    const options = [4, 8, 12]

    // Preparar dados para o gráfico
    const chartData = data?.series?.map((item) => ({
        week: item.week_start,
        weekLabel: format(parseISO(item.week_start), 'dd/MM', { locale: ptBR }),
        avgTicket: item.avg_ticket,
        items: item.items,
    })) || []

    return (
        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <LineChart className="h-5 w-5 text-primary" />
                    Elasticidade (Proxy)
                    <TooltipProvider>
                        <HelpTooltip>
                            <TooltipTrigger asChild>
                                <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-xs text-sm">
                                <p>
                                    Analisa a relação entre ticket médio e volume vendido por semana. Quando o ticket sobe e o
                                    volume cai, indica sensibilidade ao preço. Útil para decisões de pricing.
                                </p>
                            </TooltipContent>
                        </HelpTooltip>
                    </TooltipProvider>
                </CardTitle>
                <CardDescription>Ticket medio vs volume semanal</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-xs">
                    {options.map((value) => (
                        <button
                            key={value}
                            type="button"
                            onClick={() => setWeeks(value)}
                            className={
                                value === weeks
                                    ? "px-2 py-1 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                                    : "px-2 py-1 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"
                            }
                        >
                            {value}s
                        </button>
                    ))}
                </div>

                {isLoading && <div className="text-sm text-slate-500">Carregando...</div>}
                {!isLoading && !data && (
                    <div className="text-sm text-slate-500">Sem dados suficientes</div>
                )}
                {!isLoading && data && (
                    <>
                        {/* KPIs de Resumo */}
                        <div className="grid grid-cols-2 gap-2">
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-2">
                                <span className="text-xs text-slate-500 block">Ticket</span>
                                <span className={data.summary.ticket_change_percent >= 0 ? "text-sm font-semibold text-emerald-600" : "text-sm font-semibold text-rose-600"}>
                                    {data.summary.ticket_change_percent >= 0 ? '+' : ''}{data.summary.ticket_change_percent.toFixed(1)}%
                                </span>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-2">
                                <span className="text-xs text-slate-500 block">Volume</span>
                                <span className={data.summary.volume_change_percent >= 0 ? "text-sm font-semibold text-emerald-600" : "text-sm font-semibold text-rose-600"}>
                                    {data.summary.volume_change_percent >= 0 ? '+' : ''}{data.summary.volume_change_percent.toFixed(1)}%
                                </span>
                            </div>
                        </div>
                        
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-slate-500">Correlacao</span>
                            <span className="text-slate-700 dark:text-slate-200 font-medium">{data.summary.correlation.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            <TrendingUp className="h-4 w-4 text-primary" />
                            {data.summary.interpretation}
                        </div>

                        {/* Gráfico de Elasticidade */}
                        <div className="h-[180px] w-full pt-2">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                                    <XAxis 
                                        dataKey="weekLabel" 
                                        tick={{ fontSize: 10, fill: '#64748b' }}
                                        tickLine={false}
                                        axisLine={false}
                                        interval="preserveStartEnd"
                                    />
                                    <YAxis 
                                        yAxisId="ticket"
                                        tick={{ fontSize: 10, fill: '#6366F1' }}
                                        tickLine={false}
                                        axisLine={false}
                                        tickFormatter={(val) => `R$ ${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}`}
                                    />
                                    <YAxis 
                                        yAxisId="items"
                                        orientation="right"
                                        tick={{ fontSize: 10, fill: '#f97316' }}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <Tooltip
                                        content={({ active, payload, label }) => {
                                            if (!active || !payload || payload.length === 0) return null
                                            const formatCurrency = (val: number) => 
                                                new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)
                                            const formatNumber = (val: number) => 
                                                new Intl.NumberFormat('pt-BR').format(val)
                                            
                                            return (
                                                <div className="bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 p-2 text-xs">
                                                    <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">{label}</p>
                                                    <div className="space-y-1">
                                                        <div className="flex items-center gap-2">
                                                            <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                                                            <span className="text-slate-500">Ticket:</span>
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">
                                                                {formatCurrency(payload.find(p => p.dataKey === 'avgTicket')?.value || 0)}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                                                            <span className="text-slate-500">Volume:</span>
                                                            <span className="font-medium text-slate-700 dark:text-slate-200">
                                                                {formatNumber(payload.find(p => p.dataKey === 'items')?.value || 0)} itens
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        }}
                                    />
                                    <Line
                                        yAxisId="ticket"
                                        type="monotone"
                                        dataKey="avgTicket"
                                        stroke="#6366F1"
                                        strokeWidth={2}
                                        dot={{ r: 3, fill: "#6366F1", strokeWidth: 0 }}
                                        activeDot={{ r: 5 }}
                                    />
                                    <Line
                                        yAxisId="items"
                                        type="monotone"
                                        dataKey="items"
                                        stroke="#f97316"
                                        strokeWidth={2}
                                        dot={{ r: 3, fill: "#f97316", strokeWidth: 0 }}
                                        activeDot={{ r: 5 }}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>

                        {/* Legenda */}
                        <div className="flex items-center justify-center gap-4 text-xs">
                            <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                                <span className="text-slate-500">Ticket Medio</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
                                <span className="text-slate-500">Volume (itens)</span>
                            </div>
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    )
}
