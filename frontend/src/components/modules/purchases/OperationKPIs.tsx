'use client';

import { DollarSign, Box, Percent, Gauge, Banknote } from 'lucide-react';
import { ImportOperation } from '@/api/purchase';
import { usePurchaseConfigs } from '@/hooks/use-app-config';

interface Props {
    operation: ImportOperation;
}

export function OperationKPIs({ operation }: Props) {
    const containers = operation.containers || [];

    const totalFob = containers.reduce((acc, c) => acc + (c.total_products_value || 0), 0);
    const totalWeight = containers.reduce((acc, c) => {
        const itemWeight = c.items?.reduce((s, i) => s + (i.total_gross_weight || 0), 0) || 0;
        return acc + itemWeight;
    }, 0);
    const totalCbm = containers.reduce((acc, c) => {
        const itemCbm = c.items?.reduce((s, i) => s + (i.total_cbm || 0), 0) || 0;
        return acc + itemCbm;
    }, 0);
    
    // Total Import Cost in BRL
    const totalImportCost = containers.reduce((acc, c) => acc + (c.total_import_cost || 0), 0);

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

    containers.forEach(c => {
        c.items?.forEach(i => {
            const qty = i.quantity || 0;
            const margin = i.margin_no_difal_percent || 0;
            totalWeightedMargin += (margin * qty);
            totalQuantity += qty;
        });
    });

    const averageMargin = totalQuantity > 0 ? (totalWeightedMargin / totalQuantity) * 100 : 0;

    const kpis = [
        {
            label: 'Valor FOB Total',
            value: `$${totalFob.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
            icon: DollarSign,
            color: 'text-emerald-600',
            bg: 'bg-emerald-50',
        },
        {
            label: 'TTL IMPORT COST',
            value: `R$ ${totalImportCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`,
            icon: Banknote,
            color: 'text-rose-600',
            bg: 'bg-rose-50',
        },
        {
            label: 'Volume Total',
            value: totalCbm > 0 ? `${totalCbm.toFixed(2)} m³` : '— m³',
            icon: Box,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
        },
        {
            label: 'Ocupação Média',
            value: `${occupancy.toFixed(0)}%`,
            icon: Gauge,
            color: 'text-sky-600',
            bg: 'bg-sky-50',
        },
        {
            label: 'MC % sem Difal',
            value: totalQuantity > 0 ? `${averageMargin.toFixed(2)}%` : '— %',
            icon: Percent,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
        },
    ];

    return (
        <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-sm flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            {kpis.map((kpi) => (
                <div
                    key={kpi.label}
                    className="flex-1 p-5 hover:bg-slate-50/50 transition-colors flex flex-col justify-between gap-3"
                >
                    <div className="flex items-center gap-2">
                        <kpi.icon className={`w-3.5 h-3.5 ${kpi.color} opacity-70`} />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {kpi.label}
                        </span>
                    </div>
                    <div className="text-xl font-mono font-bold text-slate-800 tracking-tight tabular-nums">
                        {kpi.value}
                    </div>
                </div>
            ))}
        </div>
    );
}
