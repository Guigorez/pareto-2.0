'use client';

import { ShoppingCart, DollarSign, AlertTriangle, TrendingUp } from 'lucide-react';
import { RepurchaseSuggestion } from '@/api/repurchase';

interface Props {
    data: RepurchaseSuggestion[];
}

export function RepurchaseKPIs({ data }: Props) {
    const totalItems = data.length;
    const totalEstimatedCost = data.reduce((acc, item) => acc + item.estimated_cost, 0);
    const criticalItems = data.filter((item) => item.urgency === 'Crítico').length;
    const attentionItems = data.filter((item) => item.urgency === 'Atenção').length;

    const kpis = [
        {
            label: 'Produtos para Recompra',
            value: totalItems,
            icon: ShoppingCart,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
        },
        {
            label: 'Custo Total Estimado',
            value: totalEstimatedCost.toLocaleString('pt-BR', {
                style: 'currency',
                currency: 'BRL',
            }),
            icon: DollarSign,
            color: 'text-emerald-600',
            bg: 'bg-emerald-50',
        },
        {
            label: 'Itens Críticos (<15 dias)',
            value: criticalItems,
            icon: AlertTriangle,
            color: 'text-rose-600',
            bg: 'bg-rose-50',
        },
        {
            label: 'Itens em Atenção (<30 dias)',
            value: attentionItems,
            icon: TrendingUp,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
        },
    ];

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((kpi) => (
                <div
                    key={kpi.label}
                    className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm hover:shadow-md transition-shadow"
                >
                    <div className="flex items-center gap-3 mb-3">
                        <div className={`w-9 h-9 rounded-xl ${kpi.bg} flex items-center justify-center`}>
                            <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
                        </div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            {kpi.label}
                        </span>
                    </div>
                    <div className="text-2xl font-bold text-slate-800 tracking-tight">
                        {kpi.value}
                    </div>
                </div>
            ))}
        </div>
    );
}
