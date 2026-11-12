import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { GlobalKPI } from "@/types/inventory";
import { TrendingUp } from "lucide-react";

interface SellThroughChartProps {
    data: GlobalKPI;
}

export function SellThroughChart({ data }: SellThroughChartProps) {
    const percentage = Math.min(Math.max(data.value, 0), 100);

    return (
        <Card className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    Sell-Through (30 dias)
                </CardTitle>
                <CardDescription>Velocidade de venda do estoque atual.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col gap-4">
                    <div className="flex items-end justify-between">
                        <span className="text-3xl font-bold font-mono tabular-nums text-foreground">{data.value.toFixed(1)}%</span>
                        <span className="text-xs text-muted-foreground mb-1.5">do estoque vendido</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2.5 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                            className={`h-full ${percentage > 70 ? 'bg-emerald-500' : percentage < 30 ? 'bg-rose-500' : 'bg-indigo-500'} transition-all duration-500`}
                            style={{ width: `${percentage}%` }}
                        />
                    </div>

                    <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Lento (Overstock)</span>
                        <span>Saudável</span>
                        <span>Rápido (Ruptura)</span>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
