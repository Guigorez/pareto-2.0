import React from "react"
import { Loader2 } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { LocationPipelineData } from "../types"

interface LocationCardProps {
    data: LocationPipelineData
    isUpdating?: boolean
}

export function LocationCard({ data, isUpdating = false }: LocationCardProps) {
    const { stateSegments, cityItems } = data

    return (
        <div className={cn("flex flex-col border border-border rounded-lg bg-card overflow-hidden min-w-0 relative transition-colors duration-200", isUpdating && "border-primary/30 shadow-xs")}>
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            {/* Header Bar */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between border-b border-border bg-muted/20">
                <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground tracking-tight">Localização</h3>
                    {isUpdating && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0 opacity-80" />
                    )}
                </div>
            </div>

            {/* Content */}
            <div className={cn("p-4 sm:p-6 flex-1 flex flex-col justify-center min-w-0 transition-opacity duration-200", isUpdating && "opacity-60")}>
                {cityItems.length === 0 ? (
                    <div className="text-center py-10 text-xs text-muted-foreground">
                        Nenhuma localização registrada no período.
                    </div>
                ) : (
                    <div className="flex flex-col w-full">
                        {/* Top Multi-Segment Stacked Progress Bar (Estados) */}
                        <div className="flex flex-col gap-2 mb-6">
                            <div className="w-full h-2.5 bg-muted/40 rounded-full overflow-hidden flex">
                                {stateSegments.map((st) => (
                                    <div
                                        key={st.uf}
                                        className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                                        style={{
                                            width: `${st.share}%`,
                                            backgroundColor: st.color,
                                        }}
                                        title={`${st.name} (${st.uf}): ${st.orders} ped. · ${formatCurrency(st.revenue)} (${st.share.toFixed(1)}%)`}
                                    />
                                ))}
                            </div>

                            {/* Aligned State Acronyms & Percentages */}
                            <div className="w-full flex">
                                {stateSegments.map((st) => (
                                    <div
                                        key={st.uf}
                                        className="flex items-center justify-center gap-1 text-center overflow-hidden px-0.5"
                                        style={{ width: `${st.share}%` }}
                                        title={`${st.name}: ${st.orders} ped. · ${formatCurrency(st.revenue)} (${st.share.toFixed(1)}%)`}
                                    >
                                        <span className="font-bold text-[11px] text-foreground font-mono truncate">
                                            {st.uf}
                                        </span>
                                        {st.share >= 8 && (
                                            <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                                {st.share.toFixed(0)}%
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Cities List */}
                        <div className="space-y-4">
                            {cityItems.map((item) => (
                                <div key={item.rawName} className="flex items-center justify-between gap-4">
                                    {/* Left: Indicator dot, City Name and Subtitle (pedidos · faturamento) */}
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span
                                            className="w-2.5 h-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: item.color }}
                                        />
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-foreground truncate">
                                                {item.name}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground font-normal mt-0.5">
                                                {item.orders} {item.orders === 1 ? "pedido" : "pedidos"} · {formatCurrency(item.revenue)}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Right: Mini progress bar and Percentage */}
                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="w-14 sm:w-16 h-1.5 bg-muted/60 rounded-full overflow-hidden">
                                            <div
                                                className="h-full rounded-full transition-all duration-500"
                                                style={{
                                                    width: `${Math.max(item.share, 4)}%`,
                                                    backgroundColor: item.color,
                                                }}
                                            />
                                        </div>
                                        <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums w-8 text-right">
                                            {item.share.toFixed(0)}%
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
