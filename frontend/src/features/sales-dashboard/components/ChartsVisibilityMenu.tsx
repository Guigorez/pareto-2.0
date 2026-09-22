import React from "react"
import {
    SlidersHorizontal,
    ChevronDown,
    TrendingUp,
    PieChart,
    MapPin,
    EyeOff,
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuCheckboxItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { VisibleChartsState } from "../types"

interface ChartsVisibilityMenuProps {
    visibleCharts: VisibleChartsState
    onChange: (updater: (prev: VisibleChartsState) => VisibleChartsState) => void
    onSetAll: (value: boolean) => void
    size?: "default" | "sm"
}

export function ChartsVisibilityMenu({
    visibleCharts,
    onChange,
    onSetAll,
    size = "default",
}: ChartsVisibilityMenuProps) {
    const visibleCount =
        (visibleCharts.trend ? 1 : 0) +
        (visibleCharts.channels ? 1 : 0) +
        (visibleCharts.location ? 1 : 0)

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size={size} className="w-full sm:w-auto gap-1.5 px-3">
                    {visibleCount === 3 ? (
                        <SlidersHorizontal className="w-3.5 h-3.5 text-primary" />
                    ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span>Exibir Gráficos</span>
                    {visibleCount < 3 && (
                        <span className="ml-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            {visibleCount}/3
                        </span>
                    )}
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-64 p-2 bg-popover/95 backdrop-blur-sm border border-border/80 rounded-xl shadow-xl shadow-black/5 dark:shadow-black/30"
            >
                <div className="flex items-center justify-between px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                        <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                        <span className="text-xs font-semibold text-foreground tracking-tight">
                            Exibição de Gráficos
                        </span>
                    </div>
                    <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full tabular-nums">
                        {visibleCount} de 3
                    </span>
                </div>
                <DropdownMenuSeparator className="my-1.5 -mx-1" />
                <div className="space-y-0.5">
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.trend}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, trend: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                        className="flex items-center gap-2 px-2.5 py-2 text-xs font-medium cursor-pointer"
                    >
                        <TrendingUp className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1 text-foreground">Desempenho de Vendas</span>
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.channels}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, channels: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                        className="flex items-center gap-2 px-2.5 py-2 text-xs font-medium cursor-pointer"
                    >
                        <PieChart className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1 text-foreground">Canais</span>
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.location}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, location: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                        className="flex items-center gap-2 px-2.5 py-2 text-xs font-medium cursor-pointer"
                    >
                        <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1 text-foreground">Localização</span>
                    </DropdownMenuCheckboxItem>
                </div>
                <DropdownMenuSeparator className="my-1.5 -mx-1" />
                <div className="flex items-center gap-1 p-1 bg-muted/40 rounded-lg">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(true)
                        }}
                        disabled={visibleCount === 3}
                        className="flex-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-background/80 active:bg-background disabled:opacity-35 disabled:pointer-events-none py-1 px-2 rounded-md text-center transition-all cursor-pointer"
                    >
                        Mostrar todos
                    </button>
                    <div className="w-px h-3 bg-border/60" />
                    <button
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(false)
                        }}
                        disabled={visibleCount === 0}
                        className="flex-1 text-[11px] font-medium text-muted-foreground hover:text-destructive hover:bg-background/80 active:bg-background disabled:opacity-35 disabled:pointer-events-none py-1 px-2 rounded-md text-center transition-all cursor-pointer"
                    >
                        Ocultar todos
                    </button>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
