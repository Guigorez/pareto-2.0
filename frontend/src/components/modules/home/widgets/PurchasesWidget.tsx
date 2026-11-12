'use client'

import React, { useMemo } from 'react'
import { Ship, PackageX } from 'lucide-react'
import { useInventory } from '@/hooks/use-inventory'
import { StatusDot } from '@/components/ui/status-dot'
import { Badge } from '@/components/ui/badge'
import { WidgetShell } from '../WidgetShell'
import { WidgetSkeleton } from '../WidgetSkeleton'
import { WidgetErrorCard } from '../WidgetErrorCard'
import { WidgetSize } from '../types'

interface PurchasesWidgetProps {
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function PurchasesWidget({
    size = 'half',
    isDraggable = true,
    dragHandleProps,
}: PurchasesWidgetProps) {
    const {
        data: inventoryData,
        isLoading,
        isError,
        error,
        refetch,
        isFetching,
    } = useInventory(1000)

    const stockAlerts = useMemo(() => {
        if (!inventoryData) return []
        return inventoryData.filter((i) => i.quantity <= 0)
    }, [inventoryData])

    const ruptureCount = stockAlerts.length

    return (
        <WidgetShell
            id="purchase_rupture"
            title="Compras & Rupturas Críticas"
            subtitle="Alertas de estoque zerado e importações ativas"
            size={size}
            isDraggable={isDraggable}
            dragHandleProps={dragHandleProps}
            href="/compras"
        >
            {isLoading && !inventoryData ? (
                <WidgetSkeleton type="purchase_rupture" />
            ) : isError && !inventoryData ? (
                <WidgetErrorCard
                    error={error}
                    widgetTitle="Compras"
                    onRetry={() => void refetch()}
                    isRetrying={isFetching}
                />
            ) : (
                <div className="space-y-3.5">
                    {/* Header Alert summary */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <StatusDot
                                variant={ruptureCount > 0 ? 'critical' : 'online'}
                                size="sm"
                                ping={false}
                                pulse={false}
                            />
                            <span className="text-xs font-semibold text-foreground">
                                {ruptureCount > 0
                                    ? `${ruptureCount} produtos em ruptura imediata`
                                    : 'Nenhuma ruptura crítica identificada'}
                            </span>
                        </div>

                        <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
                            Amostra: {inventoryData?.length ?? 0} SKUs
                        </span>
                    </div>

                    {/* Critical List / Empty State */}
                    {ruptureCount > 0 ? (
                        <div className="space-y-2">
                            {stockAlerts.slice(0, 3).map((item, idx) => (
                                <div
                                    key={item.material_id ?? idx}
                                    className="flex items-center justify-between p-2.5 rounded-xl border border-rose-500/20 bg-rose-500/5 text-xs"
                                >
                                    <div className="flex flex-col min-w-0 pr-2">
                                        <span className="font-medium text-foreground truncate">
                                            {item.product_name}
                                        </span>
                                        {item.sku && (
                                            <span className="text-[10px] font-mono text-muted-foreground">
                                                SKU: {item.sku}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Badge variant="danger" size="xs" className="font-mono">
                                            Estoque: 0
                                        </Badge>
                                    </div>
                                </div>
                            ))}
                            {ruptureCount > 3 && (
                                <p className="text-[11px] text-muted-foreground text-center pt-0.5 font-mono tabular-nums">
                                    + {ruptureCount - 3} outros itens demandam recompra urgente
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="p-4 rounded-xl border border-dashed border-zinc-200/80 dark:border-zinc-800/80 flex flex-col items-center justify-center text-center">
                            <PackageX className="h-6 w-6 text-muted-foreground/40 mb-1" />
                            <p className="text-xs text-muted-foreground">
                                Todos os produtos consultados possuem saldo de estoque regular.
                            </p>
                        </div>
                    )}

                    {/* Active Maritime Shipments / Imports Box */}
                    <div className="card-surface-elevated flex items-center justify-between p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-xs">
                        <div className="flex items-center gap-2">
                            <Ship className="h-4 w-4 text-amber-500" />
                            <span className="text-muted-foreground">Contêineres e COMEX:</span>
                        </div>
                        <span className="font-mono font-medium text-foreground">
                            Processos ativos em trânsito
                        </span>
                    </div>
                </div>
            )}
        </WidgetShell>
    )
}
