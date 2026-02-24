'use client';

import React, { useMemo } from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell
} from 'recharts';
import { DefinitiveCost, ImportOperation } from '@/api/purchase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Props {
    definitiveCost: DefinitiveCost;
    operation: ImportOperation;
}

export function CostWaterfallChart({ definitiveCost, operation }: Props) {
    const data = useMemo(() => {
        // 1. Calculate FOB from Containers inside the Operation
        const totalFob = (operation.containers || []).reduce((acc, c) => acc + (c.total_products_value || 0), 0) * (operation.exchange_rate || 1);

        // 2. Aggregate Definitive Costs
        const freteSeguro = (definitiveCost.frete_gnh_value || 0); // Can include insurance if needed, but going with GNH

        const impostosImp = (definitiveCost.ii_value || 0) + (definitiveCost.ipi_value || 0) +
            (definitiveCost.pis_value || 0) + (definitiveCost.cofins_value || 0) +
            (definitiveCost.siscomex_value || 0);

        const impostosNac = (definitiveCost.icms_value || 0) + (definitiveCost.afrmm_value || 0) +
            (definitiveCost.armazenagem_dtc || 0) + (definitiveCost.armazenagem_clif || 0) +
            (definitiveCost.transporte_dtc || 0) + (definitiveCost.scanner_ioa || 0) +
            (definitiveCost.emissao_li || 0) + (definitiveCost.taxa_li || 0) +
            (definitiveCost.sda_value || 0) + (definitiveCost.transporte_value || 0);

        const outrasDespesas = (definitiveCost.honorarios_despacho || 0) + (definitiveCost.tarifas_bancarias || 0) +
            (definitiveCost.inmetro_value || 0) + (definitiveCost.recebimento_lisa || 0) +
            (definitiveCost.inspecao_qima || 0) + (definitiveCost.produtos_pi || 0) +
            (definitiveCost.produtos_mold || 0);

        const totalCusto = totalFob + freteSeguro + impostosImp + impostosNac + outrasDespesas;

        // Build Waterfall steps
        let currentTotal = 0;
        const steps = [
            { name: 'FOB (R$)', value: totalFob, isTotal: false, color: '#94a3b8' },
            { name: 'Frete', value: freteSeguro, isTotal: false, color: '#f59e0b' },
            { name: 'Imp. Importação', value: impostosImp, isTotal: false, color: '#ef4444' },
            { name: 'Nacionalização', value: impostosNac, isTotal: false, color: '#8b5cf6' },
            { name: 'Outras Despesas', value: outrasDespesas, isTotal: false, color: '#3b82f6' },
            { name: 'Custo Total', value: totalCusto, isTotal: true, color: '#10b981' },
        ];

        return steps.map((step) => {
            if (step.isTotal) {
                return {
                    name: step.name,
                    transparent: 0,
                    value: step.value,
                    color: step.color,
                    isTotal: true,
                    amount: step.value
                };
            }
            const transparent = currentTotal;
            currentTotal += step.value;
            return {
                name: step.name,
                transparent,
                value: step.value,
                color: step.color,
                isTotal: false,
                amount: step.value
            };
        });
    }, [definitiveCost, operation]);

    const formatBRL = (value: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
    };

    const CustomTooltip = ({ active, payload }: any) => {
        if (active && payload && payload.length >= 2) {
            const dataPoint = payload[1].payload; // 0 is transparent, 1 is the actual value
            return (
                <div className="bg-white p-3 border border-slate-100 shadow-xl rounded-xl">
                    <p className="font-semibold text-slate-800 mb-1">{dataPoint.name}</p>
                    <div className="flex justify-between items-center gap-4">
                        <span className="text-slate-500 text-sm">Valor:</span>
                        <span className="font-mono font-bold text-slate-700">{formatBRL(dataPoint.amount)}</span>
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <Card className="border-slate-100 shadow-sm col-span-full mb-6">
            <CardHeader className="pb-2 bg-slate-50/50 border-b border-slate-50">
                <CardTitle className="text-sm font-bold text-slate-600 uppercase tracking-widest flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-bar-chart-3"><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></svg>
                    Composição do Custo Final (Waterfall)
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={data}
                            margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis
                                dataKey="name"
                                tick={{ fontSize: 12, fill: '#64748b', fontWeight: 500 }}
                                tickLine={false}
                                axisLine={{ stroke: '#cbd5e1' }}
                            />
                            <YAxis
                                tickFormatter={(val) => `R$ ${(val / 1000).toFixed(0)}k`}
                                tick={{ fontSize: 12, fill: '#64748b' }}
                                tickLine={false}
                                axisLine={false}
                                width={80}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9', opacity: 0.5 }} />

                            {/* Base transparent bar for the floating effect */}
                            <Bar dataKey="transparent" stackId="a" fill="transparent" />

                            {/* Actual value bar */}
                            <Bar
                                dataKey="value"
                                stackId="a"
                                radius={[4, 4, 4, 4]}
                            >
                                {data.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </CardContent>
        </Card>
    );
}
