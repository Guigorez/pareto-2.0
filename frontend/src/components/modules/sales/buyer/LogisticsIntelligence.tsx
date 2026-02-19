"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TrendingUp, Truck } from "lucide-react"

interface RegionPerformance {
    region_name: string
    avg_ticket: number
    avg_freight: number
    freight_share: number
    orders_volume: number
}

interface LogisticsProps {
    regionalData: RegionPerformance[]
    avgFreightNational: number
    freightShareNational: number
}

export function LogisticsIntelligence({ regionalData, avgFreightNational, freightShareNational }: LogisticsProps) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-6">
            {/* KPI Cards */}
            <div className="lg:col-span-1 space-y-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Frete Médio Nacional</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {avgFreightNational.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Valor pago pelo cliente</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Share de Frete (Nacional)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-amber-600">
                            {freightShareNational.toFixed(1)}%
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Impacto no valor final do pedido</p>
                    </CardContent>
                </Card>

                <Card className="bg-blue-50 border-blue-100">
                    <CardContent className="pt-6">
                        <div className="flex items-start gap-3">
                            <TrendingUp className="h-5 w-5 text-blue-600 mt-0.5" />
                            <div>
                                <h4 className="font-semibold text-blue-900">Insight</h4>
                                <p className="text-sm text-blue-700 mt-1">
                                    Regiões com Frete acima de 15% tendem a ter menor conversão.
                                    Verifique estados no quadrante superior do gráfico.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Scatter Plot: Freight vs Ticket */}
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Truck className="h-4 w-4" />
                        Custo x Benefício Logístico
                    </CardTitle>
                    <CardDescription>Relação entre Ticket Médio (Eixo X) e Valor do Frete (Eixo Y)</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis
                                    type="number"
                                    dataKey="avg_ticket"
                                    name="Ticket Médio"
                                    unit=" R$"
                                    label={{ value: 'Ticket Médio (R$)', position: 'bottom', offset: 0 }}
                                />
                                <YAxis
                                    type="number"
                                    dataKey="avg_freight"
                                    name="Frete Médio"
                                    unit=" R$"
                                    label={{ value: 'Frete Médio (R$)', angle: -90, position: 'insideLeft' }}
                                />
                                <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                                <Scatter name="Estados" data={regionalData} fill="#0ea5e9">
                                    {/* Size depends on volume? Optional complexity */}
                                </Scatter>
                            </ScatterChart>
                        </ResponsiveContainer>
                    </div>
                </CardContent>
            </Card>

            {/* Detailed Table */}
            <Card className="lg:col-span-3">
                <CardHeader>
                    <CardTitle>Detalhamento por Estado</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Pedidos</TableHead>
                                <TableHead className="text-right">Ticket Médio</TableHead>
                                <TableHead className="text-right">Frete Médio</TableHead>
                                <TableHead className="text-right">% Impacto Frete</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {regionalData.sort((a, b) => b.freight_share - a.freight_share).map((row) => (
                                <TableRow key={row.region_name}>
                                    <TableCell className="font-medium">{row.region_name}</TableCell>
                                    <TableCell className="text-right">{row.orders_volume}</TableCell>
                                    <TableCell className="text-right">
                                        {row.avg_ticket.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {row.avg_freight.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <span className={`
                                    px-2 py-1 rounded-full text-xs font-bold
                                    ${row.freight_share > 15 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}
                                `}>
                                            {row.freight_share.toFixed(1)}%
                                        </span>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}
