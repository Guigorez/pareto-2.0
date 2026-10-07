import React from "react"
import { Loader2, X } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { ChannelPipelineItem } from "../types"

interface ChannelsCardProps {
    channels: ChannelPipelineItem[]
    isUpdating?: boolean
    selectedChannels?: string[]
    selectedChannel?: string | null
    onToggleChannel?: (channel: string) => void
    onClearChannels?: () => void
    onSelectChannel?: (channel: string | null) => void
}

export function ChannelsCard({
    channels,
    isUpdating = false,
    selectedChannels,
    selectedChannel = null,
    onToggleChannel,
    onClearChannels,
    onSelectChannel,
}: ChannelsCardProps) {
    const activeChannels = React.useMemo(() => {
        if (selectedChannels && selectedChannels.length > 0) {
            return selectedChannels
        }
        if (selectedChannel) {
            return [selectedChannel]
        }
        return []
    }, [selectedChannels, selectedChannel])

    const isAnySelected = activeChannels.length > 0

    const isMatch = (channelName: string) => {
        const norm = channelName.trim().toUpperCase()
        return activeChannels.some((c) => c.trim().toUpperCase() === norm)
    }

    const handleChannelClick = (channelName: string) => {
        if (onToggleChannel) {
            onToggleChannel(channelName)
            return
        }
        if (onSelectChannel) {
            if (isMatch(channelName)) {
                onSelectChannel(null)
            } else {
                onSelectChannel(channelName)
            }
        }
    }

    const handleClearAll = () => {
        if (onClearChannels) {
            onClearChannels()
        } else if (onSelectChannel) {
            onSelectChannel(null)
        }
    }

    return (
        <div className={cn("flex flex-col border border-border rounded-lg bg-card overflow-hidden min-w-0 relative transition-colors duration-200", isUpdating && "border-primary/30 shadow-xs")}>
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            {/* Header Bar */}
            <div className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between border-b border-border bg-muted/20 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm font-semibold text-foreground tracking-tight">Canais</h3>
                    {isUpdating && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0 opacity-80" />
                    )}
                </div>
                {isAnySelected ? (
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                        {activeChannels.map((chan) => (
                            <button
                                type="button"
                                key={chan}
                                onClick={(e) => {
                                    e.stopPropagation()
                                    handleChannelClick(chan)
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors cursor-pointer shrink-0"
                                title={`Remover filtro de ${chan}`}
                            >
                                <span className="truncate max-w-[100px]">{chan}</span>
                                <X className="w-3 h-3 text-primary/70 hover:text-primary shrink-0" />
                            </button>
                        ))}
                        {activeChannels.length > 1 && (
                            <button
                                type="button"
                                onClick={handleClearAll}
                                className="text-[10px] text-muted-foreground hover:text-foreground font-medium underline underline-offset-2 ml-1 cursor-pointer"
                                title="Limpar todos os filtros de canal"
                            >
                                Limpar todos
                            </button>
                        )}
                    </div>
                ) : (
                    channels.length > 0 && (Boolean(onToggleChannel) || Boolean(onSelectChannel)) && (
                        <span className="text-[11px] text-muted-foreground font-normal hidden sm:inline">
                            Clique para filtrar
                        </span>
                    )
                )}
            </div>

            {/* Content */}
            <div className={cn("p-4 sm:p-6 flex-1 flex flex-col justify-center min-w-0 transition-opacity duration-200", isUpdating && "opacity-60")}>
                {channels.length === 0 ? (
                    <div className="text-center py-10 text-xs text-muted-foreground">
                        Sem vendas por canal no período.
                    </div>
                ) : (
                    <div className="flex flex-col w-full">
                        {/* Top Multi-Segment Stacked Progress Bar */}
                        <div className="w-full h-2.5 bg-muted/40 rounded-full overflow-hidden flex mb-6">
                            {channels.map((c) => {
                                const selected = isMatch(c.name)
                                return (
                                    <button
                                        type="button"
                                        key={c.name}
                                        onClick={() => handleChannelClick(c.name)}
                                        className={cn(
                                            "h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full cursor-pointer focus:outline-hidden",
                                            isAnySelected && !selected && "opacity-30 hover:opacity-60",
                                            selected && "opacity-100 ring-2 ring-primary ring-offset-1 z-10 scale-y-110"
                                        )}
                                        style={{
                                            width: `${c.share}%`,
                                            backgroundColor: c.color,
                                        }}
                                        title={`${c.name}: ${c.orders} ped. · ${formatCurrency(c.revenue)} (${c.share.toFixed(0)}%) - Clique para alternar filtro`}
                                    />
                                )
                            })}
                        </div>

                        {/* Channels List */}
                        <div className="space-y-1.5">
                            {channels.map((item) => {
                                const selected = isMatch(item.name)
                                return (
                                    <div
                                        key={item.name}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => handleChannelClick(item.name)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault()
                                                handleChannelClick(item.name)
                                            }
                                        }}
                                        aria-pressed={selected}
                                        className={cn(
                                            "flex items-center justify-between gap-4 px-2.5 py-2 -mx-2.5 rounded-lg transition-all duration-150 cursor-pointer select-none",
                                            selected
                                                ? "bg-primary/10 ring-1 ring-primary/30 border border-primary/20 shadow-2xs"
                                                : isAnySelected
                                                ? "opacity-55 hover:opacity-100 hover:bg-muted/40"
                                                : "hover:bg-muted/40"
                                        )}
                                        title={selected ? "Clique para desmarcar canal" : `Adicionar canal ${item.name} ao filtro`}
                                    >
                                        {/* Left: Indicator dot, Name and Subtitle (pedidos · faturamento) */}
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span
                                                className={cn(
                                                    "w-2.5 h-2.5 rounded-full shrink-0 transition-transform",
                                                    selected && "ring-2 ring-primary ring-offset-2 scale-110"
                                                )}
                                                style={{ backgroundColor: item.color }}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <p className={cn("text-xs font-semibold truncate", selected ? "text-primary font-bold" : "text-foreground")}>
                                                        {item.name}
                                                    </p>
                                                    {selected && (
                                                        <span className="inline-flex items-center text-[10px] font-medium bg-primary text-primary-foreground px-1.5 py-0.2 rounded-xs">
                                                            Ativo
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-muted-foreground font-normal mt-0.5">
                                                    {item.orders} {item.orders === 1 ? "pedido" : "pedidos"} · {formatCurrency(item.revenue)}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Right: Mini progress bar, Percentage, and optional clear icon */}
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
                                            <span className={cn("text-xs font-mono tabular-nums w-8 text-right", selected ? "font-bold text-primary" : "font-medium text-muted-foreground")}>
                                                {item.share.toFixed(0)}%
                                            </span>
                                            {selected && (
                                                <X className="w-3.5 h-3.5 text-primary/70 hover:text-primary shrink-0 -mr-0.5" />
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
