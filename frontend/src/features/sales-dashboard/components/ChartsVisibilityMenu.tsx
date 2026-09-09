import React from "react"
import { EyeOff, ChevronDown } from "lucide-react"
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
}

export function ChartsVisibilityMenu({
    visibleCharts,
    onChange,
    onSetAll,
}: ChartsVisibilityMenuProps) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="action" className="w-full sm:w-auto shadow-2xs">
                    <EyeOff className="w-3.5 h-3.5 text-primary" />
                    Ocultar Gráficos
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-56 p-1.5 bg-card border border-border rounded-lg shadow-xl"
            >
                <div className="px-2 py-1.5 text-xs font-semibold text-foreground">
                    Exibição de Gráficos
                </div>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuCheckboxItem
                    checked={visibleCharts.trend}
                    onCheckedChange={(checked) =>
                        onChange((prev) => ({ ...prev, trend: !!checked }))
                    }
                    className="text-xs font-medium cursor-pointer"
                >
                    Desempenho de Vendas
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                    checked={visibleCharts.channels}
                    onCheckedChange={(checked) =>
                        onChange((prev) => ({ ...prev, channels: !!checked }))
                    }
                    className="text-xs font-medium cursor-pointer"
                >
                    Canais
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                    checked={visibleCharts.location}
                    onCheckedChange={(checked) =>
                        onChange((prev) => ({ ...prev, location: !!checked }))
                    }
                    className="text-xs font-medium cursor-pointer"
                >
                    Localização
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator className="my-1" />
                <div className="flex items-center justify-between px-1 pt-1 pb-0.5">
                    <button
                        type="button"
                        onClick={() => onSetAll(true)}
                        className="text-[11px] text-muted-foreground hover:text-foreground font-medium px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                    >
                        Mostrar todos
                    </button>
                    <button
                        type="button"
                        onClick={() => onSetAll(false)}
                        className="text-[11px] text-muted-foreground hover:text-destructive font-medium px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                    >
                        Ocultar todos
                    </button>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
