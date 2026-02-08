'use client'

import { useSalesForecast } from "@/hooks/use-sales"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { Loader2, TrendingUp } from "lucide-react"
import { Area, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from "recharts"
import { parseISO, getDate, format } from "date-fns"
import { ptBR } from "date-fns/locale"

export function SalesForecastChart() {
    const { data, isLoading, error } = useSalesForecast()

    if (isLoading) {
        return (
            <div className="flex h-[350px] items-center justify-center border rounded-lg bg-white/50">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
            </div>
        )
    }

    if (error || !data) return null

    // Filtro dinâmico para o mês atual
    const now = new Date();
    const targetMonth = now.getMonth();
    const targetYear = now.getFullYear();

    const filterTargetMonth = (item: any) => {
        const d = parseISO(item.date);
        return d.getMonth() === targetMonth && d.getFullYear() === targetYear;
    };


    // Consolidar dados por data para evitar duplicatas no eixo X
    const dataMap = new Map();

    // 1. Processar Histórico (Realizado)
    (data.history || []).filter(filterTargetMonth).forEach((item: any) => {
        const dateKey = item.date;
        if (!dataMap.has(dateKey)) {
            dataMap.set(dateKey, {
                day: getDate(parseISO(dateKey)),
                date: dateKey,
                realizado: null,
                previsao: null,
                lower: null,
                upper: null
            });
        }
        const entry = dataMap.get(dateKey);
        entry.realizado = item.value;
    });

    // 2. Processar Previsão
    (data.forecast || []).filter(filterTargetMonth).forEach((item: any) => {
        const dateKey = item.date;
        if (!dataMap.has(dateKey)) {
            dataMap.set(dateKey, {
                day: getDate(parseISO(dateKey)),
                date: dateKey,
                realizado: null,
                previsao: null,
                lower: null,
                upper: null
            });
        }
        const entry = dataMap.get(dateKey);
        entry.previsao = item.value;
        entry.lower = item.lower;
        entry.upper = item.upper;
    });

    // 3. Converter para array e ordenar
    const combinedData = Array.from(dataMap.values())
        .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const today = new Date().getDate()

    return (
        <Card className="border-0 shadow-sm w-full dark:bg-slate-900/50">
            <CardHeader className="pb-2">
                <CardTitle className="text-lg flex items-center gap-2 text-slate-900 dark:text-slate-100">
                    <TrendingUp className="h-5 w-5 text-primary" />
                    Tendência de Vendas (Diária)
                </CardTitle>
                <CardDescription>
                    Linha Sólida: Realizado | Linha Tracejada: Previsão baseada em histórico
                </CardDescription>
            </CardHeader>
            <CardContent className="pl-0">
                <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={combinedData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="colorPrevisao" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.1} />
                                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" className="dark:opacity-10" />
                            <XAxis
                                dataKey="day"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tick={{ fontSize: 11, fill: '#64748b', fontWeight: 500 }}
                                interval={1}
                                tickFormatter={(val) => String(val).padStart(2, '0')}
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tickMargin={12}
                                tick={{ fontSize: 11, fill: '#64748b' }}
                                tickFormatter={(val) => `R$ ${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}`}
                            />
                            <Tooltip
                                contentStyle={{
                                    borderRadius: '12px',
                                    border: 'none',
                                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                                    padding: '12px',
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)'
                                }}
                                formatter={(value: any, name: any) => [
                                    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value as number),
                                    name === 'realizado' ? 'Venda Real' :
                                        name === 'previsao' ? 'Previsão' : name
                                ]}
                                labelFormatter={(label) => `Dia ${String(label).padStart(2, '0')} de ${format(now, 'MMMM', { locale: ptBR })}`}
                            />

                            {/* Área de Previsão */}
                            <Area
                                type="monotone"
                                dataKey="previsao"
                                stroke="transparent"
                                fill="url(#colorPrevisao)"
                                name="previsao_area"
                            />

                            {/* Linha de Previsão */}
                            <Line
                                type="monotone"
                                dataKey="previsao"
                                stroke="#6366F1"
                                strokeWidth={2}
                                strokeDasharray="5 5"
                                dot={false}
                                activeDot={{ r: 4 }}
                                name="previsao"
                            />

                            {/* Linha de Realizado */}
                            <Line
                                type="monotone"
                                dataKey="realizado"
                                stroke="#6366F1"
                                strokeWidth={3}
                                dot={{ r: 4, fill: "#6366F1", strokeWidth: 2, stroke: "#fff" }}
                                activeDot={{ r: 6, strokeWidth: 0 }}
                                name="realizado"
                            />

                            {/* Linha de Hoje */}
                            {now.getMonth() === targetMonth && now.getFullYear() === targetYear && (
                                <ReferenceLine x={today} stroke="#ef4444" strokeDasharray="3 3" label={{ position: 'top', value: 'Hoje', fill: '#ef4444', fontSize: 11, fontWeight: 'bold' }} />
                            )}
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    )
}
