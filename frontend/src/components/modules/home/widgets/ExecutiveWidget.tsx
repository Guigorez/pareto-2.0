'use client'

import React from 'react'
import { Award, BarChart3, ShieldCheck, Zap } from 'lucide-react'
import { formatCurrency } from '@/lib/utils'
import { WidgetShell } from '../WidgetShell'
import { WidgetSize } from '../types'

interface ExecutiveWidgetProps {
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function ExecutiveWidget({
    size = 'full',
    isDraggable = true,
    dragHandleProps,
}: ExecutiveWidgetProps) {
    const ebitda = 165800.0
    const achievementRate = 94.2
    const inventoryHealth = 88.5
    const slaRate = 97.8

    return (
        <WidgetShell
            id="executive"
            title="Visão Executiva & Metas Globais"
            subtitle="Cockpit estratégico consolidado para diretoria e gerência"
            size={size}
            isDraggable={isDraggable}
            dragHandleProps={dragHandleProps}
            href="/vendas"
        >
            <div className="space-y-4">
                {/* 4 Pillars Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* KPI 1: EBITDA */}
                    <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[11px] font-medium">EBITDA Estimado</span>
                            <Zap className="h-4 w-4 text-indigo-500" />
                        </div>
                        <p className="text-xl font-bold font-mono text-foreground tabular-nums mt-1">
                            {formatCurrency(ebitda)}
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5">Margem Operacional ~34%</span>
                    </div>

                    {/* KPI 2: Meta de Vendas */}
                    <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[11px] font-medium">Atingimento de Meta</span>
                            <BarChart3 className="h-4 w-4 text-emerald-500" />
                        </div>
                        <div>
                            <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                                {achievementRate}%
                            </p>
                            <div className="w-full bg-zinc-200/80 dark:bg-zinc-800 rounded-full h-1.5 mt-1 overflow-hidden">
                                <div
                                    className="bg-emerald-500 h-full rounded-full"
                                    style={{ width: `${Math.min(achievementRate, 100)}%` }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* KPI 3: Saúde do Inventário */}
                    <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[11px] font-medium">Índice do Estoque</span>
                            <ShieldCheck className="h-4 w-4 text-blue-500" />
                        </div>
                        <p className="text-xl font-bold font-mono text-blue-600 dark:text-blue-400 tabular-nums mt-1">
                            {inventoryHealth}%
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5">Disponibilidade Ativa</span>
                    </div>

                    {/* KPI 4: SLA Operacional */}
                    <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex flex-col justify-between">
                        <div className="flex items-center justify-between text-muted-foreground">
                            <span className="text-[11px] font-medium">SLA Geral</span>
                            <Award className="h-4 w-4 text-amber-500" />
                        </div>
                        <p className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                            {slaRate}%
                        </p>
                        <span className="text-[10px] text-muted-foreground mt-0.5">Expedição & Atendimento</span>
                    </div>
                </div>
            </div>
        </WidgetShell>
    )
}
