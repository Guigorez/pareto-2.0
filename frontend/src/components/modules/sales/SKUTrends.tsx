'use client'

import { TrendingUp, TrendingDown, Minus, ArrowUpRight, ArrowDownRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface SKUTrendsProps {
    data: any[]
}

export function SKUTrends({ data }: SKUTrendsProps) {
    if (!data || data.length === 0) return (
        <Card className="h-full border-none shadow-sm flex items-center justify-center p-8">
            <p className="text-muted-foreground text-sm italic">Sem tendências detectadas para este período.</p>
        </Card>
    )

    const formatBRL = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

    return (
        <Card className="h-full border-none shadow-sm">
            <CardHeader className="pb-2 border-b">
                <CardTitle className="text-lg">Tendências de Portfólio</CardTitle>
                <CardDescription>
                    Produtos com maior variação de performance (YoY/MoM)
                </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
                <div className="divide-y divide-slate-100">
                    {data.map((item: any, idx: number) => {
                        const isUp = item.trend_score > 0
                        const isSignificant = Math.abs(item.trend_score) > 20

                        return (
                            <div key={idx} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors group">
                                <div className="flex flex-col min-w-0 pr-4">
                                    <span className="text-sm font-bold text-slate-800 truncate group-hover:text-blue-600 transition-colors">
                                        {item.product_name}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono tracking-tight uppercase">
                                        SKU: {item.sku}
                                    </span>
                                </div>

                                <div className="flex items-center gap-4 flex-shrink-0">
                                    <div className="text-right">
                                        <div className="text-xs font-bold text-slate-700">
                                            {item.units_sold} <span className="text-[10px] font-normal text-slate-400">un</span>
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                            Vol. Período
                                        </div>
                                    </div>

                                    <div className={cn(
                                        "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-black",
                                        isUp ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                                    )}>
                                        {isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                                        {Math.abs(item.trend_score).toFixed(1)}%
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {data.length >= 5 && (
                    <div className="p-3 bg-slate-50/50 text-center border-t">
                        <button className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-blue-600 transition-colors">
                            Ver Análise Completa de Tendência
                        </button>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
