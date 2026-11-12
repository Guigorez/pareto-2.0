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
        { name: 'Fresco (0-30d)', value: data["0-30d"], color: 'var(--chart-2)' },
        { name: 'Normal (31-90d)', value: data["31-90d"], color: 'var(--chart-1)' },
        { name: 'Lento (91-180d)', value: data["91-180d"], color: 'var(--chart-3)' },
        { name: 'Parado (180d+)', value: data["180d+"], color: 'var(--chart-4)' },
    ];

    return (
        <Card className="col-span-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <CardHeader>
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-medium text-foreground">Aging do Estoque (Idade)</CardTitle>
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help opacity-60 hover:opacity-100 transition-opacity" />
                            </TooltipTrigger>
                            <TooltipContent className="max-w-[200px]">
                                <p><strong>Qualidade do Estoque</strong></p>
                                <p className="mt-1 text-xs">Classifica seu estoque pela velocidade de giro. Fresco = Gira rápido. Parado = Sem vendas há mais de 180 dias.</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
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
                            tick={{ fontSize: 11, fill: 'var(--muted-foreground)', fontFamily: 'var(--font-sans)' }}
                            interval={0}
                        />
                        <RechartsTooltip
                            formatter={(value: any) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                            cursor={{ fill: 'var(--muted)', opacity: 0.25 }}
                            contentStyle={{
                                backgroundColor: 'var(--popover)',
                                border: '1px solid var(--border)',
                                borderRadius: 'var(--radius)',
                                color: 'var(--popover-foreground)',
                                fontSize: '12px',
                            }}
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
