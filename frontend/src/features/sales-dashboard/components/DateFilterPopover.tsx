import React from "react"
import { Calendar as CalendarIcon, Search, Check } from "lucide-react"
import { DateRange } from "react-day-picker"
import { ptBR } from "date-fns/locale"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { ComparisonType, DatePresetItem, PeriodPresetKey } from "../types"

interface DateFilterPopoverProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    triggerDateDisplay: string
    dateFilter: PeriodPresetKey
    customRange: DateRange | undefined
    onSelectPreset: (preset: DatePresetItem) => void
    onCustomRangeChange: (range: DateRange | undefined) => void
    isComparing: boolean
    onComparingChange: (comparing: boolean) => void
    comparisonType: ComparisonType
    onComparisonTypeChange: (type: ComparisonType) => void
    customCompareRange: DateRange | undefined
    onCustomCompareRangeChange: (range: DateRange | undefined) => void
    presetSearchTerm: string
    onPresetSearchChange: (term: string) => void
    filteredPresets: DatePresetItem[]
    activeCalendarTab: "primary" | "compare"
    onActiveCalendarTabChange: (tab: "primary" | "compare") => void
    isMobileViewport?: boolean
}

export function DateFilterPopover({
    open,
    onOpenChange,
    triggerDateDisplay,
    dateFilter,
    customRange,
    onSelectPreset,
    onCustomRangeChange,
    isComparing,
    onComparingChange,
    comparisonType,
    onComparisonTypeChange,
    customCompareRange,
    onCustomCompareRangeChange,
    presetSearchTerm,
    onPresetSearchChange,
    filteredPresets,
    activeCalendarTab,
    onActiveCalendarTabChange,
    isMobileViewport = false,
}: DateFilterPopoverProps) {
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger asChild>
                <Button
                    size="action"
                    variant="outline"
                    className={cn(
                        "col-span-2 sm:col-span-1 w-full sm:w-auto justify-start gap-2 shadow-2xs",
                        isComparing && "border-primary/50 ring-1 ring-primary/20 bg-primary/[0.03]",
                    )}
                >
                    <CalendarIcon className="w-3.5 h-3.5 text-foreground/80" />
                    {triggerDateDisplay}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                className="w-[calc(100vw-1.5rem)] sm:w-auto sm:max-w-none max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden p-0 bg-card border border-border rounded-2xl shadow-2xl"
                align="end"
            >
                <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-border/80">
                    {/* Left sidebar: Search Input + Dynamic Presets List + Compare Toggle */}
                    <div className="w-full sm:w-[195px] flex flex-col justify-between shrink-0 bg-muted/10">
                        <div>
                            {/* Search Input Bar */}
                            <div className="p-2.5 pb-2 border-b border-border/80 bg-muted/20">
                                <div className="relative">
                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/70" />
                                    <input
                                        type="text"
                                        placeholder="Buscar período..."
                                        value={presetSearchTerm}
                                        onChange={(e) => onPresetSearchChange(e.target.value)}
                                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-background border border-border rounded-lg outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/70"
                                    />
                                </div>
                            </div>

                            {/* Presets List */}
                            <div className="p-2 flex flex-col gap-0.5 max-h-[250px] overflow-y-auto">
                                {filteredPresets.map((preset) => {
                                    const isSelected = dateFilter === preset.key
                                    return (
                                        <button
                                            key={preset.key}
                                            type="button"
                                            onClick={() => onSelectPreset(preset)}
                                            className={cn(
                                                "w-full min-h-11 flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-colors cursor-pointer select-none text-left",
                                                isSelected
                                                    ? "bg-primary/10 text-primary font-semibold"
                                                    : "text-foreground/80 hover:bg-muted/50 hover:text-foreground font-normal",
                                            )}
                                        >
                                            <span>{preset.label}</span>
                                            {isSelected && (
                                                <Check className="w-4 h-4 text-primary stroke-[2.5]" />
                                            )}
                                        </button>
                                    )
                                })}
                                {filteredPresets.length === 0 && (
                                    <div className="p-4 text-center text-xs text-muted-foreground">
                                        Nenhum período encontrado
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Comparative Mode Toggle & Options */}
                        <div className="p-2.5 pt-2 border-t border-border/80 bg-muted/20 flex flex-col gap-2">
                            <div className="flex items-center justify-between px-1">
                                <span className="text-xs font-semibold text-foreground">
                                    Comparar
                                </span>
                                <Switch
                                    checked={isComparing}
                                    onCheckedChange={onComparingChange}
                                />
                            </div>

                            {isComparing && (
                                <div className="flex flex-col gap-1 bg-card/60 p-1 rounded-md border border-border/80">
                                    <button
                                        type="button"
                                        onClick={() => onComparisonTypeChange("previous_period")}
                                        className={cn(
                                            "w-full min-h-11 text-left px-2 py-2 text-xs rounded transition-colors cursor-pointer",
                                            comparisonType === "previous_period"
                                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                    >
                                        Período anterior
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onComparisonTypeChange("same_period_last_year")}
                                        className={cn(
                                            "w-full min-h-11 text-left px-2 py-2 text-xs rounded transition-colors cursor-pointer",
                                            comparisonType === "same_period_last_year"
                                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                    >
                                        Ano anterior (YoY)
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right side: Calendar & Tabs */}
                    <div className="flex flex-col">
                        {isComparing && (
                            <div className="p-2.5 border-b border-border/80 bg-muted/10 flex items-center justify-center">
                                <div className="inline-flex rounded-lg p-0.5 bg-muted/60 border border-border">
                                    <button
                                        type="button"
                                        onClick={() => onActiveCalendarTabChange("primary")}
                                        className={cn(
                                            "min-h-11 px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer",
                                            activeCalendarTab === "primary"
                                                ? "bg-background text-foreground shadow-xs"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                    >
                                        Período Principal
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onActiveCalendarTabChange("compare")}
                                        className={cn(
                                            "min-h-11 px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer",
                                            activeCalendarTab === "compare"
                                                ? "bg-background text-foreground shadow-xs"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                    >
                                        Período de Comparação
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="p-2">
                            {(!isComparing || activeCalendarTab === "primary") ? (
                                <Calendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={customRange?.from || new Date()}
                                    selected={customRange}
                                    onSelect={(range) => {
                                        onCustomRangeChange(range)
                                    }}
                                    numberOfMonths={isMobileViewport ? 1 : 2}
                                    locale={ptBR}
                                />
                            ) : (
                                <Calendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={customCompareRange?.from || new Date()}
                                    selected={customCompareRange}
                                    onSelect={(range) => {
                                        onCustomCompareRangeChange(range)
                                        onComparisonTypeChange("custom")
                                    }}
                                    numberOfMonths={isMobileViewport ? 1 : 2}
                                    locale={ptBR}
                                />
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer Controls */}
                <div className="p-3 border-t border-border bg-muted/20 flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={() => {
                            onSelectPreset({ label: "Hoje", key: "hoje" })
                            onOpenChange(false)
                        }}
                        className="min-h-11 px-2 text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                        Hoje
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="min-h-11 px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded-lg transition-colors cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <Button
                            size="touch"
                            className="h-11 sm:h-8 px-4 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg shadow-sm"
                            onClick={() => onOpenChange(false)}
                        >
                            Aplicar
                        </Button>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    )
}
