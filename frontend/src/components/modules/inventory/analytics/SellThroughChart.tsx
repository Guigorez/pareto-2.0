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
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                    <TrendingUp className="h-4 w-4" />
                    Sell-Through (30 dias)
                </CardTitle>
                <CardDescription>Velocidade de venda do estoque atual.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col gap-4">
                    <div className="flex items-end justify-between">
                        <span className="text-4xl font-bold">{data.value.toFixed(1)}%</span>
                        <span className="text-sm text-muted-foreground mb-2">do estoque vendido</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-4 w-full bg-secondary rounded-full overflow-hidden">
                        <div
                            className={`h-full ${percentage > 70 ? 'bg-emerald-500' : percentage < 30 ? 'bg-red-500' : 'bg-blue-500'} transition-all duration-500`}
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
