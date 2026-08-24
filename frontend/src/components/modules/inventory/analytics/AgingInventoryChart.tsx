import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HelpCircle } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, Cell } from 'recharts';

interface AgingInventoryChartProps {
    data: Record<string, number>;
}

export function AgingInventoryChart({ data }: AgingInventoryChartProps) {
    const chartData = [
        { name: 'Fresco (0-30d)', value: data["0-30d"], color: 'var(--chart-1, #10b981)' },
        { name: 'Normal (31-90d)', value: data["31-90d"], color: 'var(--chart-2, #3b82f6)' },
        { name: 'Lento (91-180d)', value: data["91-180d"], color: 'var(--chart-3, #f59e0b)' },
        { name: 'Parado (180d+)', value: data["180d+"], color: 'var(--chart-4, #ef4444)' },
    ];

    return (
        <Card className="col-span-2">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium">Aging do Estoque (Idade)</CardTitle>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-50 hover:opacity-100 transition-opacity" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[200px]">
                            <p><strong>Qualidade do Estoque</strong></p>
                            <p className="mt-1 text-xs">Classifica seu estoque pela velocidade de giro. Fresco = Gira rápido. Parado = Sem vendas há mais de 180 dias.</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
            </CardHeader>
            <CardContent className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical" margin={{ left: 40 }}>
                        <XAxis type="number" hide />
                        <YAxis
                            dataKey="name"
                            type="category"
                            width={100}
                            tick={{ fontSize: 12 }}
                            interval={0}
                        />
                        <RechartsTooltip
                            formatter={(value: any) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            cursor={{ fill: 'transparent' }}
                        />
                        <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={30}>
                            {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </CardContent>
        </Card>
    );
}
