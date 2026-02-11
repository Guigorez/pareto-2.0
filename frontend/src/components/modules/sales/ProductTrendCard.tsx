'use client'

import { useMemo, useState } from "react"
import { useSalesProductTrends } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { ArrowDownRight, ArrowUpRight, HelpCircle, PackageSearch } from "lucide-react"
import { startOfDay, subDays } from "date-fns"
import { Area, AreaChart, ResponsiveContainer, Tooltip as RechartsTooltip } from "recharts"

export function ProductTrendCard() {
    const [days, setDays] = useState(30)
    const endDate = startOfDay(new Date())
    const startDate = startOfDay(subDays(endDate, days - 1))
    const { data, isLoading } = useSalesProductTrends({ startDate, endDate })

    const options = [7, 30, 90]

    const items = useMemo(() => {
        if (!data) return []
        return data
    }, [data])

    const topShareGainer = useMemo(() => {
        if (!items.length) return null
        return items.reduce((best, item) => {
            if (!best) return item
            return item.share_delta_percent > best.share_delta_percent ? item : best
        }, null as (typeof items[number] | null))
    }, [items])

    return (
        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                    <PackageSearch className="h-5 w-5 text-primary" />
                    Tendência de Produtos
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-xs text-sm">
                                <p>
                                    Compara receita e participação de cada produto entre dois períodos consecutivos. Setas verdes
                                    indicam crescimento, vermelhas indicam queda no share de receita.
                                </p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </CardTitle>
                <CardDescription>Variação de receita e share vs período anterior</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-xs">
                    {options.map((value) => (
                        <button
                            key={value}
                            type="button"
                            onClick={() => setDays(value)}
                            className={
                                value === days
                                    ? "px-2 py-1 rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                                    : "px-2 py-1 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"
                            }
                        >
                            {value}d
                        </button>
                    ))}
                </div>

                {isLoading && <div className="text-sm text-slate-500">Carregando...</div>}
                {!isLoading && (!data || data.length === 0) && (
                    <div className="text-sm text-slate-500">Sem dados suficientes</div>
                )}
                {!isLoading && items.map((item) => {
                    const positive = item.revenue_delta_percent >= 0
                    const marginPositive = item.margin_percent >= 15
                    const sparkData = item.series.map((point) => ({ value: point.revenue, date: point.date }))
                    return (
                        <div key={item.product_name} className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{item.product_name}</p>
                                    {topShareGainer?.product_name === item.product_name && (
                                        <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-600 bg-emerald-100/70 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">
                                            +share
                                        </span>
                                    )}
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        marginPositive 
                                            ? "text-emerald-700 bg-emerald-50 border border-emerald-100" 
                                            : "text-rose-700 bg-rose-50 border border-rose-100"
                                    }`}>
                                        {item.margin_percent.toFixed(1)}%
                                    </span>
                                </div>
                                    <p className="text-xs text-slate-500">
                                        Share: {item.current_share_percent.toFixed(1)}% ({item.share_delta_percent >= 0 ? '+' : ''}{item.share_delta_percent.toFixed(1)}%)
                                    </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="relative w-16 h-6 overflow-visible">
                                    <ResponsiveContainer width="100%" height="100%" className="overflow-visible">
                                        <AreaChart data={sparkData}>
                                            <Area
                                                type="monotone"
                                                dataKey="value"
                                                stroke={positive ? "#16a34a" : "#e11d48"}
                                                fill="transparent"
                                                strokeWidth={2}
                                                dot={false}
                                            />
                                            <RechartsTooltip
                                                isAnimationActive={false}
                                                allowEscapeViewBox={{ x: true, y: true }}
                                                cursor={{ stroke: positive ? "#16a34a" : "#e11d48", strokeWidth: 1, strokeDasharray: "2 2" }}
                                                content={({ active, payload, coordinate }) => {
                                                    if (!active || !payload?.length || !coordinate) return null
                                                    const entry = payload[0]?.payload
                                                    const entryDate = entry?.date
                                                    const value = payload[0]?.value
                                                    const date = entryDate ? new Date(entryDate) : null
                                                    const label = date && !Number.isNaN(date.getTime())
                                                        ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(date)
                                                        : entryDate
                                                    return (
                                                        <div
                                                            style={{
                                                                position: 'absolute',
                                                                left: coordinate.x,
                                                                top: coordinate.y - 8,
                                                                transform: 'translate(-50%, -100%)',
                                                                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                                                                borderRadius: '8px',
                                                                padding: '8px 10px',
                                                                color: '#fff',
                                                                fontSize: '11px',
                                                                fontWeight: 700,
                                                                zIndex: 9999,
                                                                pointerEvents: 'none',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            <div>{label}</div>
                                                            <div>
                                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value))}
                                                            </div>
                                                        </div>
                                                    )
                                                }}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                                <div className="flex items-center gap-1 text-sm font-semibold">
                                    {positive ? (
                                        <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                                    ) : (
                                        <ArrowDownRight className="h-4 w-4 text-rose-600" />
                                    )}
                                    <span className={positive ? "text-emerald-600" : "text-rose-600"}>
                                        {positive ? '+' : ''}{item.revenue_delta_percent.toFixed(1)}%
                                    </span>
                                </div>
                            </div>
                        </div>
                    )
                })}
            </CardContent>
        </Card>
    )
}
