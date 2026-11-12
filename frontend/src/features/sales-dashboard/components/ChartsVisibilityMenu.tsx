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
import { Badge } from "@/components/ui/badge"
import { BareButton, Button } from "@/components/ui/button"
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
                        <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
                    ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-500" />
                    )}
                    <span>Exibição</span>
                    {visibleCount < 3 && (
                        <Badge variant="amber" size="xs" className="ml-0.5 tabular-nums">
                            {visibleCount}/3
                        </Badge>
                    )}
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <div className="flex items-center justify-between px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5">
                        <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Exibição de Gráficos
                        </span>
                    </div>
                    <Badge variant="zinc" size="xs" className="tabular-nums">
                        {visibleCount} de 3
                    </Badge>
                </div>
                <DropdownMenuSeparator />
                <div className="space-y-0.5">
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.trend}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, trend: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                    >
                        <TrendingUp className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1">Desempenho de Vendas</span>
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.channels}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, channels: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                    >
                        <PieChart className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1">Canais</span>
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem
                        checked={visibleCharts.location}
                        onCheckedChange={(checked) =>
                            onChange((prev) => ({ ...prev, location: !!checked }))
                        }
                        onSelect={(e) => e.preventDefault()}
                    >
                        <MapPin className="size-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1">Localização</span>
                    </DropdownMenuCheckboxItem>
                </div>
                <DropdownMenuSeparator />
                <div className="flex items-center gap-1 p-1 bg-zinc-100/70 dark:bg-zinc-900/60 border border-black/[0.06] dark:border-white/[0.08] rounded-lg">
                    <BareButton
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(true)
                        }}
                        disabled={visibleCount === 3}
                        className="flex-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-white dark:hover:bg-[#18181b] active:bg-white dark:active:bg-[#18181b] disabled:opacity-35 disabled:pointer-events-none py-1 px-2 rounded-md text-center transition-all cursor-pointer"
                    >
                        Mostrar todos
                    </BareButton>
                    <div className="w-px h-3 bg-zinc-200 dark:bg-zinc-800" />
                    <BareButton
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(false)
                        }}
                        disabled={visibleCount === 0}
                        className="flex-1 text-[11px] font-medium text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-white dark:hover:bg-[#18181b] active:bg-white dark:active:bg-[#18181b] disabled:opacity-35 disabled:pointer-events-none py-1 px-2 rounded-md text-center transition-all cursor-pointer"
                    >
                        Ocultar todos
                    </BareButton>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
