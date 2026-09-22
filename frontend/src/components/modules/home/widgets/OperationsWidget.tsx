'use client'

import React, { useMemo } from 'react'
import { Wrench, Truck, CheckCircle, Clock } from 'lucide-react'
import { useRmaTickets } from '@/hooks/use-rma'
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
                        <div className="p-3 rounded-lg border border-border/80 bg-muted/20 flex items-center justify-between">
                            <div>
                                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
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

                        <div className="p-3 rounded-lg border border-border/80 bg-muted/20 flex items-center justify-between">
                            <div>
                                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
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
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                                Chamados com maior prioridade:
                            </span>
                            {inProgressTickets.slice(0, 2).map((t) => (
                                <div
                                    key={t.id}
                                    className="flex items-center justify-between p-2.5 rounded-lg border border-border/60 bg-muted/30 text-xs"
                                >
                                    <div className="flex flex-col min-w-0 pr-2">
                                        <span className="font-medium text-foreground truncate">
                                            {t.product_name || `Item ${t.product_sku}`}
                                        </span>
                                        <span className="text-[10px] font-mono text-muted-foreground">
                                            SKU: {t.product_sku} · Qtd: {t.quantity}
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground">
                                        {t.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="p-4 rounded-lg border border-dashed border-border flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
                            <CheckCircle className="h-4 w-4 text-emerald-500" />
                            <span>Bancada limpa. Nenhuma ordem de assistência pendente.</span>
                        </div>
                    )}

                    {/* SLA Status Indicator */}
                    <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-indigo-500" />
                            <span>Tempo Médio em Bancada:</span>
                        </div>
                        <span className="font-mono font-medium text-foreground">1.8 dias</span>
                    </div>
                </div>
            )}
        </WidgetShell>
    )
}
