'use client'

import { ProductMarginAnalysis } from "@/api/margin"
import {
    CartesianGrid,
    ResponsiveContainer,
    Scatter,
    ScatterChart,
    Tooltip,
    XAxis,
    YAxis,
    ZAxis,
    ReferenceLine
} from "recharts"

interface MarginScatterPlotProps {
    data: ProductMarginAnalysis[]
}

export function MarginScatterPlot({ data }: MarginScatterPlotProps) {
    if (!data || data.length === 0) return null

    // Calculate medians for the Reference Lines
    const sortedByVolume = [...data].sort((a, b) => a.volume_sold - b.volume_sold)
    const medianVolume = sortedByVolume[Math.floor(sortedByVolume.length / 2)]?.volume_sold || 0

    const sortedByMargin = [...data].sort((a, b) => a.margin_percent - b.margin_percent)
    const medianMargin = sortedByMargin[Math.floor(sortedByMargin.length / 2)]?.margin_percent || 0

    // Formatters
    const formatPercent = (val: number) => `${val.toFixed(1)}%`
    const formatBRL = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

    // Custom Tooltip
    const CustomTooltip = ({ active, payload }: any) => {
        if (active && payload && payload.length) {
            const d = payload[0].payload as ProductMarginAnalysis
            return (
                <div className="rounded-lg border bg-background p-3 shadow-md max-w-[250px]">
                    <p className="font-semibold text-sm mb-1">{d.product_name}</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                        <span className="text-muted-foreground">Volume:</span>
                        <span className="font-medium text-right">{d.volume_sold} un</span>

                        <span className="text-muted-foreground">Margem (%):</span>
                        <span className="font-medium text-right text-emerald-600">{d.margin_percent.toFixed(2)}%</span>

                        <span className="text-muted-foreground">Margem (R$):</span>
                        <span className="font-medium text-right">{formatBRL(d.margin_brl)}</span>

                        <span className="text-muted-foreground">Custo CIF:</span>
                        <span className="font-medium text-right text-red-600">{formatBRL(d.avg_cif_cost)}</span>

                        <span className="text-muted-foreground">Preço Venda:</span>
                        <span className="font-medium text-right">{formatBRL(d.avg_sale_price)}</span>
                    </div>
                    <div className="mt-2 text-xs font-bold text-center p-1 bg-muted rounded">
                        {d.category_quadrant}
                    </div>
                </div>
            )
        }
        return null
    }

    // Group data by quadrant for different colors
    const stars = data.filter(d => d.category_quadrant === 'Stars')
    const cashCows = data.filter(d => d.category_quadrant === 'Cash Cows')
    const questionMarks = data.filter(d => d.category_quadrant === 'Question Marks')
    const dogs = data.filter(d => d.category_quadrant === 'Dogs')

    return (
        <div className="w-full h-[400px] bg-white rounded-md border p-4">
            <div className="mb-4">
                <h3 className="text-sm font-semibold">Matriz de Oportunidades (BCG)</h3>
                <p className="text-xs text-muted-foreground">Tamanho da bolha = Receita Total</p>
            </div>
            <ResponsiveContainer width="100%" height="90%">
                <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.5} />

                    <XAxis
                        type="number"
                        dataKey="volume_sold"
                        name="Volume Vendido"
                        tick={{ fontSize: 12 }}
                        label={{ value: "Volume Vendido", position: "insideBottom", offset: -10, fontSize: 12 }}
                    />

                    <YAxis
                        type="number"
                        dataKey="margin_percent"
                        name="Margem %"
                        tickFormatter={formatPercent}
                        tick={{ fontSize: 12 }}
                        label={{ value: "Margem (%)", angle: -90, position: "insideLeft", fontSize: 12 }}
                    />

                    <ZAxis
                        type="number"
                        dataKey="total_revenue"
                        range={[50, 600]}
                        name="Receita Total"
                    />

                    <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<CustomTooltip />} />

                    {/* Reference lines (Medians) */}
                    <ReferenceLine x={medianVolume} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'top', value: 'Mediana Vol', fill: '#94a3b8', fontSize: 10 }} />
                    <ReferenceLine y={medianMargin} stroke="#94a3b8" strokeDasharray="3 3" label={{ position: 'right', value: 'Mediana %', fill: '#94a3b8', fontSize: 10 }} />

                    {/* Scatters by Quadrant */}
                    <Scatter name="Stars" data={stars} fill="var(--chart-1, #eab308)" opacity={0.8} />
                    <Scatter name="Cash Cows" data={cashCows} fill="var(--chart-2, #10b981)" opacity={0.8} />
                    <Scatter name="Question Marks" data={questionMarks} fill="var(--chart-3, #3b82f6)" opacity={0.8} />
                    <Scatter name="Dogs" data={dogs} fill="var(--chart-4, #ef4444)" opacity={0.8} />

                </ScatterChart>
            </ResponsiveContainer>
        </div>
    )
}
