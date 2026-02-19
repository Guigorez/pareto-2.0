"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, Legend } from "recharts"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Users, MapPin } from "lucide-react"

interface StatePerformance {
    uf: string
    total_revenue: number
    orders_count: number
    share_percent: number
}

interface DemographicsProps {
    genderData: { name: string; value: number }[]
    topStates: StatePerformance[]
}

const GENDER_COLORS = {
    "Masculino": "#3b82f6", // blue-500
    "Feminino": "#ec4899", // pink-500
    "Não informado": "#9ca3af" // gray-400
}

export function Demographics({ genderData, topStates }: DemographicsProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Gender Distribution */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Users className="h-4 w-4" />
                        Gênero
                    </CardTitle>
                    <CardDescription>Distribuição de vendas por sexo declarado</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={genderData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={60}
                                    outerRadius={80}
                                    paddingAngle={5}
                                    dataKey="value"
                                >
                                    {genderData.map((entry, index) => (
                                        <Cell
                                            key={`cell-${index}`}
                                            fill={GENDER_COLORS[entry.name as keyof typeof GENDER_COLORS] || "#9ca3af"}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                />
                                <Legend verticalAlign="bottom" height={36} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </CardContent>
            </Card>

            {/* Top States Ranking */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <MapPin className="h-4 w-4" />
                        Top Estados
                    </CardTitle>
                    <CardDescription>Ranking por volume de vendas</CardDescription>
                </CardHeader>
                <CardContent className="h-[300px] pr-0">
                    <ScrollArea className="h-full pr-4">
                        <div className="space-y-4">
                            {topStates.map((state, index) => (
                                <div key={state.uf} className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`
                                    flex h-8 w-8 items-center justify-center rounded-full font-bold text-xs
                                    ${index < 3 ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}
                                `}>
                                            {index + 1}º
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-medium text-sm">{state.uf}</span>
                                            <span className="text-xs text-muted-foreground">{state.orders_count} pedidos</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="font-medium text-sm">
                                            {state.total_revenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {state.share_percent.toFixed(1)}% do total
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>
                </CardContent>
            </Card>
        </div>
    )
}
