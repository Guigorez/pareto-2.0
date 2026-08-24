'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList } from 'recharts'
import { Badge } from "@/components/ui/badge"
import { Loader2 } from "lucide-react"

interface ParetoChartProps {
    data?: any[]
    isLoading?: boolean
}

export function ParetoChart({ data, isLoading }: ParetoChartProps) {
    if (isLoading) {
        return (
            <Card className="col-span-1 h-full min-h-[400px] flex items-center justify-center border-0 shadow-sm">
                <Loader2 className="h-8 w-8 text-primary" />
            </Card>
        )
    }

    if (!data || data.length === 0) {
        return (
            <Card className="col-span-1 h-full min-h-[400px] flex items-center justify-center border-0 shadow-sm">
                <p className="text-muted-foreground">Sem dados disponíveis para o período.</p>
            </Card>
        )
    }

    // Processar dados para gráfico
    const chartData = data.slice(0, 10).map((item, index) => ({
        name: item.product_name.length > 25 ? item.product_name.substring(0, 25) + '...' : item.product_name,
        fullName: item.product_name,
        value: item.total_revenue,
        share: 0 // TODO: Calcular share acumulado se quiser linha de Pareto real
    })).sort((a, b) => a.value - b.value) // Sort ascending for vertical bar chart to show top at top (reversed y-axis logic usually needed or just data order)

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    return (
        <Card className="col-span-1 border-0 shadow-md bg-white dark:bg-card h-full">
            <CardHeader>
                <CardTitle className="flex items-center justify-between">
                    <span>Top 10 Produtos (Curva A)</span>
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20">
                        Top {data.length}
                    </Badge>
                </CardTitle>
                <CardDescription>
                    Produtos que geram a maior receita acumulada.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            layout="vertical"
                            data={chartData}
                            margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                            <XAxis type="number" hide />
                            <YAxis
                                type="category"
                                dataKey="name"
                                width={150}
                                tick={{ fontSize: 11, fill: '#64748B' }}
                                interval={0}
                            />
                            <Tooltip
                                cursor={{ fill: 'transparent' }}
                                content={({ active, payload }) => {
                                    if (active && payload && payload.length) {
                                        const data = payload[0].payload;
                                        return (
                                            <div className="bg-slate-900 text-white text-xs rounded-lg py-2 px-3 shadow-xl">
                                                <p className="font-bold mb-1">{data.fullName}</p>
                                                <p className="text-sm font-mono font-semibold" style={{ color: "var(--chart-1, var(--primary))" }}>
                                                    {formatCurrency(data.value)}
                                                </p>
                                            </div>
                                        );
                                    }
                                    return null;
                                }}
                            />
                            <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                                {chartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill="var(--chart-1, var(--primary))" />
                                ))}
                                <LabelList
                                    dataKey="value"
                                    position="right"
                                    formatter={(val: any) => formatCurrency(Number(val))}
                                    style={{ fontSize: '10px', fill: '#64748B', fontWeight: 600 }}
                                />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    )
}
