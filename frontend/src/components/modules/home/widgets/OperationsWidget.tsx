'use client'

import React, { useMemo } from 'react'
import { Wrench, Truck, CheckCircle, Clock } from 'lucide-react'
import { useRmaTickets } from '@/hooks/use-rma'
import { Badge } from '@/components/ui/badge'
import { WidgetShell } from '../WidgetShell'
import { WidgetSkeleton } from '../WidgetSkeleton'
import { WidgetErrorCard } from '../WidgetErrorCard'
import { WidgetSize } from '../types'

interface OperationsWidgetProps {
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function OperationsWidget({
    size = 'half',
    isDraggable = true,
    dragHandleProps,
}: OperationsWidgetProps) {
    const {
        data: rmaTickets,
        isLoading,
        isError,
        error,
        refetch,
        isFetching,
    } = useRmaTickets()

    const inProgressTickets = useMemo(() => {
        if (!rmaTickets) return []
        return rmaTickets.filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
    }, [rmaTickets])

    const totalInBench = inProgressTickets.length

    return (
        <WidgetShell
            id="operations"
            title="Operações & Assistência Técnica"
            subtitle="Chamados de bancada (RMA) e fluxo logístico"
            size={size}
            isDraggable={isDraggable}
            dragHandleProps={dragHandleProps}
            href="/operacoes"
        >
            {isLoading && !rmaTickets ? (
                <WidgetSkeleton type="operations" />
            ) : isError && !rmaTickets ? (
                <WidgetErrorCard
                    error={error}
                    widgetTitle="Operações"
                    onRetry={() => void refetch()}
                    isRetrying={isFetching}
                />
            ) : (
                <div className="space-y-3.5">
                    {/* Top KPI Cards: RMA + Expedição */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex items-center justify-between">
                            <div>
                                <span className="text-[11px] font-medium text-muted-foreground">
                                    RMA em Bancada
                                </span>
                                <p className="text-xl font-bold font-mono text-foreground tabular-nums mt-0.5">
                                    {totalInBench}
                                </p>
                            </div>
                            <div className="h-8 w-8 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                <Wrench className="h-4 w-4" />
                            </div>
                        </div>

                        <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex items-center justify-between">
                            <div>
                                <span className="text-[11px] font-medium text-muted-foreground">
                                    Expedição do Dia
                                </span>
                                <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                                    Operando
                                </p>
                            </div>
                            <div className="h-8 w-8 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                <Truck className="h-4 w-4" />
                            </div>
                        </div>
                    </div>

                    {/* RMA Tickets preview */}
                    {totalInBench > 0 ? (
                        <div className="space-y-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                Chamados com maior prioridade:
                            </span>
                            {inProgressTickets.slice(0, 2).map((t) => (
                                <div
                                    key={t.id}
                                    className="flex items-center justify-between p-2.5 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-xs"
                                >
                                    <div className="flex flex-col min-w-0 pr-2">
                                        <span className="font-medium text-foreground truncate">
                                            {t.product_name || `Item ${t.product_sku}`}
                                        </span>
                                        <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
                                            SKU: {t.product_sku} · Qtd: {t.quantity}
                                        </span>
                                    </div>
                                    <Badge variant="secondary" size="xs" className="font-mono">
                                        {t.status}
                                    </Badge>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="p-4 rounded-lg border border-dashed border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                            <CheckCircle className="h-4 w-4 text-emerald-500" />
                            <span>Bancada limpa. Nenhuma ordem de assistência pendente.</span>
                        </div>
                    )}

                    {/* SLA Status Indicator */}
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-200/60 dark:border-zinc-800/60 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-indigo-500" />
                            <span>Tempo Médio em Bancada:</span>
                        </div>
                        <span className="font-mono tabular-nums font-medium text-foreground">1.8 dias</span>
                    </div>
                </div>
            )}
        </WidgetShell>
    )
}
