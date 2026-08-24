'use client'

import {
    CartesianGrid,
    ResponsiveContainer,
    Scatter,
    ScatterChart,
    Tooltip,
    XAxis,
    YAxis,
    ZAxis,
    LineChart,
    Line,
    Legend
} from "recharts"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

interface PriceElasticityChartProps {
    data: any
}

export function PriceElasticityChart({ data }: PriceElasticityChartProps) {
    if (!data || !data.correlation_data) return (
        <Card className="h-full border-none shadow-sm flex items-center justify-center p-8">
            <p className="text-muted-foreground text-sm italic">Dados de elasticidade insuficiente para este período.</p>
        </Card>
    )

    // correlation_data: [{avg_price, total_qty}]
    const chartData = data.correlation_data.map((item: any) => ({
        price: item.avg_price,
        qty: item.total_qty
    })).sort((a: any, b: any) => a.price - b.price)

    const formatBRL = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

    return (
        <Card className="h-full border-none shadow-sm">
            <CardHeader className="pb-2 border-b">
                <div className="flex justify-between items-start">
                    <div>
                        <CardTitle className="text-lg">Elasticidade de Preço</CardTitle>
                        <CardDescription>
                            Relação entre Preço Médio e Volume de Vendas (Últimas 8 semanas)
                        </CardDescription>
                    </div>
                    <div className="text-right">
                        <div className="text-sm font-bold text-blue-600">
                            {data.elasticity_coefficient?.toFixed(2) || 'N/A'}
                        </div>
                        <div className="text-[10px] text-muted-foreground uppercase font-bold">Coeficiente</div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                            <XAxis
                                type="number"
                                dataKey="price"
                                name="Preço"
                                unit="R$"
                                tickFormatter={(val) => `R$${val}`}
                                tick={{ fontSize: 11 }}
                                label={{ value: 'Preço Praticado (R$)', position: 'insideBottom', offset: -10, fontSize: 10 }}
                            />
                            <YAxis
                                type="number"
                                dataKey="qty"
                                name="Volume"
                                tick={{ fontSize: 11 }}
                                label={{ value: 'Volume Vendido', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle' }, fontSize: 10 }}
                            />
                            <Tooltip
                                cursor={{ strokeDasharray: '3 3' }}
                                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                formatter={(value: any, name: any) => [
                                    name === 'Preço' ? formatBRL(value) : `${value} un`,
                                    name
                                ]}
                            />
                            <Scatter name="Vendas" data={chartData} fill="var(--chart-1, #3b82f6)" fillOpacity={0.7} line={{ stroke: 'var(--chart-1, #3b82f6)', strokeWidth: 1.5, strokeDasharray: '5 5' }} />
                        </ScatterChart>
                    </ResponsiveContainer>
                </div>

                <div className="mt-4 p-3 bg-blue-50/50 rounded-lg border border-blue-100/50 text-xs text-blue-800">
                    <p className="font-semibold mb-1">💡 Insight Estratégico:</p>
                    <p className="leading-relaxed opacity-80">
                        {data.elasticity_coefficient < -1
                            ? "Produto Altamente Elástico: Pequenas reduções no preço tendem a gerar aumentos significativos no volume."
                            : data.elasticity_coefficient > -1 && data.elasticity_coefficient < 0
                                ? "Produto Inelástico: O volume é pouco sensível ao preço. Oportunidade para testar margens maiores."
                                : "Tendência mista detectada. Verifique sazonalidade ou ruptura de estoque nos períodos de queda."}
                    </p>
                </div>
            </CardContent>
        </Card>
    )
}
