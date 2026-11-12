"use client"

import { useState } from "react"
import { MapPin } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { formatCurrency, formatNumber } from "@/lib/utils"
import type { LocationPipelineData } from "../types"

interface LocationCardProps {
    data: LocationPipelineData
    isUpdating?: boolean
}

function formatShare(share: number) {
    return `${share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`
}

export function LocationCard({ data, isUpdating = false }: LocationCardProps) {
    const { stateSegments, cityItems, hasStateData = stateSegments.length > 0, stateUnavailableMessage } = data
    const [view, setView] = useState<"cities" | "states">("cities")
    const hasLocations = cityItems.length > 0 || hasStateData
    const effectiveView = !hasStateData ? "cities" : view
    const isShowingStates = effectiveView === "states"

    const ranking = (isShowingStates
        ? stateSegments.map((state) => ({ ...state, key: state.uf }))
        : cityItems.map((city) => ({ ...city, key: city.rawName })))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)

    return (
        <section
            aria-label="Localização das vendas"
            aria-busy={isUpdating}
            className="relative min-w-0 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
        >
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold tracking-tight">Localização</h3>
                    {isUpdating && <Spinner size="xs" variant="primary" />}
                </div>
                {hasLocations && (
                    <SegmentedControl<"cities" | "states">
                        size="xs"
                        aria-label="Agrupar localização por"
                        value={effectiveView}
                        onChange={setView}
                        items={[
                            { id: "cities", label: "Cidades", disabled: cityItems.length === 0 },
                            {
                                id: "states",
                                label: "Estados",
                                disabled: !hasStateData,
                                title: !hasStateData ? (stateUnavailableMessage || "Ranking por estado indisponível sem dados consolidados da federação.") : undefined,
                            },
                        ]}
                    />
                )}
            </div>

            {!hasLocations ? (
                <div className="p-5">
                    <EmptyState
                        size="sm"
                        icon={<MapPin />}
                        title="Sem localização registrada"
                        description="Nenhum pedido com endereço mapeado neste período."
                    />
                </div>
            ) : isShowingStates && !hasStateData ? (
                <div className="p-5">
                    <EmptyState
                        size="sm"
                        icon={<MapPin />}
                        title="Ranking estadual indisponível"
                        description={stateUnavailableMessage || "Dados consolidados de faturamento por estado não fornecidos na consulta."}
                    />
                </div>
            ) : ranking.length === 0 ? (
                <div className="p-5">
                    <EmptyState
                        size="sm"
                        icon={<MapPin />}
                        title={isShowingStates ? "Sem vendas por estado" : "Sem vendas por cidade"}
                        description="Nenhum registro encontrado para este agrupamento."
                    />
                </div>
            ) : (
                <div className="px-5 pb-4 pt-5">
                    <ol className="space-y-5" aria-label={isShowingStates ? "Estados por faturamento" : "Cidades por faturamento"}>
                        {ranking.map((item) => (
                            <li key={item.key}>
                                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-1">
                                    <span className="min-w-0 break-words text-xs font-medium">{item.name}</span>
                                    <span className="whitespace-nowrap text-xs font-medium tabular-nums">{formatCurrency(item.revenue)}</span>
                                    <span className="min-w-10 text-right text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">{formatShare(item.share)}</span>
                                    <span className="col-span-3 text-[11px] tabular-nums text-muted-foreground">
                                        {formatNumber(item.orders)} {item.orders === 1 ? "pedido" : "pedidos"}
                                    </span>
                                </div>
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                                    <div
                                        className="h-full rounded-full bg-indigo-600 transition-[width] duration-200 motion-reduce:transition-none dark:bg-indigo-400"
                                        style={{ width: `${Math.max(0, Math.min(100, item.share))}%` }}
                                    />
                                </div>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-5 text-[11px] text-muted-foreground">
                        {isShowingStates ? "Top 5 Estados no faturamento total" : "Participação no faturamento total das vendas"}
                    </p>
                </div>
            )}
        </section>
    )
}
