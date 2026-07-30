'use client';

import { DollarSign, Box, Percent, Gauge, Banknote } from 'lucide-react';
import { ImportOperation } from '@/api/purchase';
import { usePurchaseConfigs } from '@/hooks/use-app-config';

interface Props {
    operation: ImportOperation;
}

export function OperationKPIs({ operation }: Props) {
    const containers = operation.containers || [];
    const operationItems = operation.items || [];
    const allItems = [...operationItems, ...containers.flatMap(c => c.items || [])];

    const totalFob = allItems.reduce((acc, i) => acc + (i.total_fob || ((i.quantity || 0) * (i.unit_fob || 0)) || 0), 0);
    const totalWeight = allItems.reduce((acc, i) => acc + (i.total_gross_weight || 0), 0);
    const totalCbm = allItems.reduce((acc, i) => acc + (i.total_cbm || 0), 0);
    
    // Total Import Cost in BRL
    const totalImportCost = allItems.reduce((acc, i) => acc + (i.real_total_import_cost || i.total_import_cost || 0), 0);

    const purchaseConfigs = usePurchaseConfigs()

    // Container capacity by type — from user settings
    const CONTAINER_CAPACITY: Record<string, number> = {
        "20'": purchaseConfigs.cbm_20dry,
        "40'": purchaseConfigs.cbm_40std,
        "40' HC": purchaseConfigs.cbm_40hc,
        "40' NOR": purchaseConfigs.cbm_40nor,
        "20' Reefer": purchaseConfigs.cbm_20reefer,
        "40' Reefer": purchaseConfigs.cbm_40reefer,
    };
    const containerCapacity = CONTAINER_CAPACITY["40' HC"]; // default 40'HC
    const occupancy = totalCbm > 0 ? (totalCbm / (containers.length * containerCapacity || containerCapacity)) * 100 : 0;

    let totalWeightedMargin = 0;
    let totalQuantity = 0;

    allItems.forEach(i => {
        const qty = i.quantity || 0;
        const margin = i.margin_no_difal_percent || 0;
        totalWeightedMargin += (margin * qty);
        totalQuantity += qty;
    });

    const averageMargin = totalQuantity > 0 ? (totalWeightedMargin / totalQuantity) * 100 : 0;

    const kpis = [
        {
            label: 'Valor FOB Total',
            value: `$${totalFob.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
            icon: DollarSign,
            color: 'text-emerald-500',
        },
        {
            label: 'TTL IMPORT COST',
            value: `R$ ${totalImportCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
            icon: Banknote,
            color: 'text-rose-400',
        },
        {
            label: 'Volume Total',
            value: totalCbm > 0 ? `${totalCbm.toFixed(2)} m³` : '— m³',
            icon: Box,
            color: 'text-blue-500',
        },
        {
            label: 'Ocupação Média',
            value: `${occupancy.toFixed(0)}%`,
            icon: Gauge,
            color: 'text-sky-500',
        },
        {
            label: 'MC % sem Difal',
            value: totalQuantity > 0 ? `${averageMargin.toFixed(2)}%` : '— %',
            icon: Percent,
            color: 'text-amber-500',
        },
    ];

    return (
        <section className="bg-white rounded-xl shadow-sm border border-slate-200 grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            {kpis.map((kpi) => (
                <div
                    key={kpi.label}
                    className="p-5 flex flex-col hover:bg-slate-50/50 transition-colors"
                >
                    <div className="flex items-center gap-1.5 mb-2">
                        <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
                        <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                            {kpi.label}
                        </span>
                    </div>
                    <div className="text-xl font-bold tracking-tight text-slate-900">
                        {kpi.value}
                    </div>
                </div>
            ))}
        </section>
    );
}
