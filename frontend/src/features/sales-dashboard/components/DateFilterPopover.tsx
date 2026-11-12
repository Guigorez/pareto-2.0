import { Input } from "@/components/ui/input"
import React, { useState, useMemo } from "react"
import { Calendar as CalendarIcon, Search, Check } from "lucide-react"
import { DateRange } from "react-day-picker"
import { ptBR } from "date-fns/locale"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { BareButton, Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { ComparisonType, DatePresetItem, PeriodPresetKey } from "../types"
import { resolveActiveRange, resolveComparisonRange, formatDateRange } from "../periods"

export interface DateFilterApplyPayload {
    dateFilter: PeriodPresetKey
    customRange: DateRange | undefined
    isComparing: boolean
    comparisonType: ComparisonType
    customCompareRange: DateRange | undefined
}

interface DateFilterPopoverProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    triggerDateDisplay: string
    dateFilter: PeriodPresetKey
    customRange: DateRange | undefined
    onSelectPreset?: (preset: DatePresetItem) => void
    onCustomRangeChange?: (range: DateRange | undefined) => void
    isComparing: boolean
    onComparingChange?: (comparing: boolean) => void
    comparisonType: ComparisonType
    onComparisonTypeChange?: (type: ComparisonType) => void
    customCompareRange: DateRange | undefined
    onCustomCompareRangeChange?: (range: DateRange | undefined) => void
    presetSearchTerm: string
    onPresetSearchChange: (term: string) => void
    filteredPresets: DatePresetItem[]
    activeCalendarTab: "primary" | "compare"
    onActiveCalendarTabChange?: (tab: "primary" | "compare") => void
    onApplyFilter?: (payload: DateFilterApplyPayload) => void
    isMobileViewport?: boolean
    size?: "default" | "sm"
}

interface DateFilterPopoverPanelProps {
    dateFilter: PeriodPresetKey
    customRange: DateRange | undefined
    isComparing: boolean
    comparisonType: ComparisonType
    customCompareRange: DateRange | undefined
    activeCalendarTab: "primary" | "compare"
    onActiveCalendarTabChange?: (tab: "primary" | "compare") => void
    onApplyFilter?: (payload: DateFilterApplyPayload) => void
    onSelectPreset?: (preset: DatePresetItem) => void
    onCustomRangeChange?: (range: DateRange | undefined) => void
    onComparingChange?: (comparing: boolean) => void
    onComparisonTypeChange?: (type: ComparisonType) => void
    onCustomCompareRangeChange?: (range: DateRange | undefined) => void
    presetSearchTerm: string
    onPresetSearchChange: (term: string) => void
    filteredPresets: DatePresetItem[]
    onClose: () => void
    isMobileViewport?: boolean
}

function DateFilterPopoverPanel({
    dateFilter,
    customRange,
    isComparing,
    comparisonType,
    customCompareRange,
    activeCalendarTab,
    onActiveCalendarTabChange,
    onApplyFilter,
    onSelectPreset,
    onCustomRangeChange,
    onComparingChange,
    onComparisonTypeChange,
    onCustomCompareRangeChange,
    presetSearchTerm,
    onPresetSearchChange,
    filteredPresets,
    onClose,
    isMobileViewport = false,
}: DateFilterPopoverPanelProps) {
    // Draft staging states initialized directly from props on mount
    const [draftDateFilter, setDraftDateFilter] = useState<PeriodPresetKey>(dateFilter)
    const [draftCustomRange, setDraftCustomRange] = useState<DateRange | undefined>(customRange)
    const [draftIsComparing, setDraftIsComparing] = useState<boolean>(isComparing)
    const [draftComparisonType, setDraftComparisonType] = useState<ComparisonType>(comparisonType)
    const [draftCustomCompareRange, setDraftCustomCompareRange] = useState<DateRange | undefined>(customCompareRange)
    const [draftActiveCalendarTab, setDraftActiveCalendarTab] = useState<"primary" | "compare">(activeCalendarTab)

    // Initial month computation on mount
    const [draftPrimaryMonth, setDraftPrimaryMonth] = useState<Date>(() => {
        if (customRange?.from) return customRange.from
        const resolved = resolveActiveRange(dateFilter, customRange)
        return resolved.startDate || new Date()
    })

    const [draftCompareMonth, setDraftCompareMonth] = useState<Date>(() => {
        if (customCompareRange?.from) return customCompareRange.from
        const resolvedPrimary = resolveActiveRange(dateFilter, customRange)
        const resolvedCompare = resolveComparisonRange(
            isComparing,
            comparisonType,
            customCompareRange,
            dateFilter,
            resolvedPrimary.startDate,
            resolvedPrimary.endDate,
        )
        return resolvedCompare.prevStartDate || new Date()
    })

    // Compute live draft resolutions for display and calendar highlights
    const draftResolvedPrimary = useMemo(
        () => resolveActiveRange(draftDateFilter, draftCustomRange),
        [draftDateFilter, draftCustomRange],
    )

    const draftResolvedCompare = useMemo(
        () =>
            resolveComparisonRange(
                draftIsComparing,
                draftComparisonType,
                draftCustomCompareRange,
                draftDateFilter,
                draftResolvedPrimary.startDate,
                draftResolvedPrimary.endDate,
            ),
        [
            draftIsComparing,
            draftComparisonType,
            draftCustomCompareRange,
            draftDateFilter,
            draftResolvedPrimary.startDate,
            draftResolvedPrimary.endDate,
        ],
    )

    const draftPrimarySelected = useMemo<DateRange>(() => {
        if (draftCustomRange?.from) return draftCustomRange
        return {
            from: draftResolvedPrimary.startDate,
            to: draftResolvedPrimary.endDate,
        }
    }, [draftCustomRange, draftResolvedPrimary])

    const draftCompareSelected = useMemo<DateRange>(() => {
        if (draftCustomCompareRange?.from) return draftCustomCompareRange
        return {
            from: draftResolvedCompare.prevStartDate,
            to: draftResolvedCompare.prevEndDate,
        }
    }, [draftCustomCompareRange, draftResolvedCompare])

    const draftFooterDisplay = useMemo(() => {
        const primaryText = formatDateRange(draftResolvedPrimary.startDate, draftResolvedPrimary.endDate)
        if (!draftIsComparing) return primaryText
        return `${primaryText} vs. ${draftResolvedCompare.formattedCompareRange}`
    }, [draftResolvedPrimary, draftIsComparing, draftResolvedCompare])

    // Handlers
    const handleSelectDraftPreset = (preset: DatePresetItem) => {
        setDraftDateFilter(preset.key)
        if (preset.from && preset.to) {
            setDraftCustomRange({ from: preset.from, to: preset.to })
            setDraftPrimaryMonth(preset.from)
        } else {
            setDraftCustomRange(undefined)
            const resolved = resolveActiveRange(preset.key, undefined)
            setDraftPrimaryMonth(resolved.startDate)
        }
    }

    const handleSelectPrimaryCalendar = (range: DateRange | undefined) => {
        setDraftCustomRange(range)
        if (range?.from) {
            setDraftDateFilter("custom")
        }
    }

    const handleSelectCompareCalendar = (range: DateRange | undefined) => {
        setDraftCustomCompareRange(range)
        setDraftComparisonType("custom")
    }

    const handleTabChange = (tab: "primary" | "compare") => {
        setDraftActiveCalendarTab(tab)
        onActiveCalendarTabChange?.(tab)
    }

    const handleApply = () => {
        if (onApplyFilter) {
            onApplyFilter({
                dateFilter: draftDateFilter,
                customRange: draftCustomRange,
                isComparing: draftIsComparing,
                comparisonType: draftComparisonType,
                customCompareRange: draftCustomCompareRange,
            })
        } else {
            if (draftCustomRange) {
                onCustomRangeChange?.(draftCustomRange)
            } else {
                onSelectPreset?.({
                    key: draftDateFilter,
                    label: draftFooterDisplay,
                })
            }
            onComparingChange?.(draftIsComparing)
            onComparisonTypeChange?.(draftComparisonType)
            onCustomCompareRangeChange?.(draftCustomCompareRange)
        }
        onClose()
    }

    return (
        <div className="flex flex-col">
            <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-zinc-200/80 dark:divide-zinc-800/80">
                {/* Left sidebar: Search Input + Presets List + Compare Toggle */}
                <div className="w-full sm:w-[195px] flex flex-col justify-between shrink-0 bg-zinc-50/40 dark:bg-zinc-900/20">
                    <div>
                        {/* Search Input Bar */}
                        <div className="p-2.5 pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40">
                            <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/70" />
                                <Input
                                    type="text"
                                    aria-label="Buscar período"
                                    placeholder="Buscar período..."
                                    value={presetSearchTerm}
                                    onChange={(e) => onPresetSearchChange(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && filteredPresets.length > 0) {
                                            e.preventDefault()
                                            handleSelectDraftPreset(filteredPresets[0])
                                        }
                                    }}
                                    className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg outline-none focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30 transition-all placeholder:text-muted-foreground/70"
                                />
                            </div>
                        </div>

                        {/* Presets List */}
                        <div className="p-2 flex flex-col gap-0.5 max-h-[250px] overflow-y-auto">
                            {filteredPresets.map((preset) => {
                                const isSelected = draftDateFilter === preset.key
                                return (
                                    <BareButton
                                        key={preset.key}
                                        type="button"
                                        onClick={() => handleSelectDraftPreset(preset)}
                                        className={cn(
                                            "w-full flex items-center justify-between px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer select-none text-left",
                                            preset.description ? "min-h-[42px]" : "h-8",
                                            isSelected
                                                ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                                                : "text-foreground/80 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/50 hover:text-foreground font-normal",
                                            preset.parsed && !isSelected && "bg-indigo-500/[0.04] border border-indigo-500/20",
                                        )}
                                    >
                                        <div className="flex flex-col min-w-0 pr-1">
                                            <span className="truncate">{preset.label}</span>
                                            {preset.description && (
                                                <span className="text-[10px] text-muted-foreground font-normal truncate">
                                                    {preset.description}
                                                </span>
                                            )}
                                        </div>
                                        {isSelected && (
                                            <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 stroke-[2.5] shrink-0" />
                                        )}
                                    </BareButton>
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
                    <div className="p-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col gap-2">
                        <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-semibold text-foreground">
                                Comparar
                            </span>
                            <Switch
                                checked={draftIsComparing}
                                onCheckedChange={setDraftIsComparing}
                            />
                        </div>

                        {draftIsComparing && (
                            <div className="flex flex-col gap-1 bg-zinc-100/80 dark:bg-[#18181b] p-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80">
                                <BareButton
                                    type="button"
                                    onClick={() => setDraftComparisonType("previous_period")}
                                    className={cn(
                                        "w-full h-8 text-left px-2 py-1.5 text-xs rounded-md transition-colors cursor-pointer",
                                        draftComparisonType === "previous_period"
                                            ? "bg-white dark:bg-[#131316] text-foreground font-semibold shadow-2xs border border-zinc-200/80 dark:border-zinc-700/80"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    Período anterior
                                </BareButton>
                                <BareButton
                                    type="button"
                                    onClick={() => setDraftComparisonType("same_period_last_year")}
                                    className={cn(
                                        "w-full h-8 text-left px-2 py-1.5 text-xs rounded-md transition-colors cursor-pointer",
                                        draftComparisonType === "same_period_last_year"
                                            ? "bg-white dark:bg-[#131316] text-foreground font-semibold shadow-2xs border border-zinc-200/80 dark:border-zinc-700/80"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    Ano anterior (YoY)
                                </BareButton>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right side: Calendar & Tabs */}
                <div className="flex flex-col">
                    {draftIsComparing && (
                        <div className="p-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-center">
                            <SegmentedControl
                                size="xs"
                                layoutId="sales-date-compare-tab"
                                items={[
                                    { id: "primary", label: "Período Principal" },
                                    { id: "compare", label: "Período de Comparação" },
                                ]}
                                value={draftActiveCalendarTab}
                                onChange={handleTabChange}
                            />
                        </div>
                    )}

                    <div className="p-2">
                        {(!draftIsComparing || draftActiveCalendarTab === "primary") ? (
                            <Calendar
                                initialFocus
                                mode="range"
                                showOutsideDays={false}
                                month={draftPrimaryMonth}
                                onMonthChange={setDraftPrimaryMonth}
                                selected={draftPrimarySelected}
                                onSelect={handleSelectPrimaryCalendar}
                                numberOfMonths={isMobileViewport ? 1 : 2}
                                locale={ptBR}
                            />
                        ) : (
                            <Calendar
                                initialFocus
                                mode="range"
                                showOutsideDays={false}
                                month={draftCompareMonth}
                                onMonthChange={setDraftCompareMonth}
                                selected={draftCompareSelected}
                                onSelect={handleSelectCompareCalendar}
                                numberOfMonths={isMobileViewport ? 1 : 2}
                                locale={ptBR}
                            />
                        )}
                    </div>
                </div>
            </div>

            {/* Footer Controls */}
            <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate max-w-[200px] sm:max-w-[260px]">
                    <span className="font-semibold text-foreground font-mono tabular-nums truncate">
                        {draftFooterDisplay}
                    </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        size="sm"
                        onClick={handleApply}
                    >
                        Aplicar
                    </Button>
                </div>
            </div>
        </div>
    )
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
    onApplyFilter,
    isMobileViewport = false,
    size = "default",
}: DateFilterPopoverProps) {
    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger asChild>
                <Button
                    size={size}
                    variant="outline"
                    className={cn(
                        "col-span-2 sm:col-span-1 w-full sm:w-auto justify-start gap-2",
                        isComparing && "border-indigo-500/50 ring-1 ring-indigo-500/20 bg-indigo-500/[0.04]",
                    )}
                >
                    <CalendarIcon className="w-3.5 h-3.5 text-foreground/80" />
                    {triggerDateDisplay}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                className="w-[calc(100vw-1.5rem)] sm:w-auto sm:max-w-none max-h-[calc(100dvh-1rem)] overflow-y-auto overflow-x-hidden p-0 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl"
                align="end"
            >
                {open && (
                    <DateFilterPopoverPanel
                        key={String(open)}
                        dateFilter={dateFilter}
                        customRange={customRange}
                        isComparing={isComparing}
                        comparisonType={comparisonType}
                        customCompareRange={customCompareRange}
                        activeCalendarTab={activeCalendarTab}
                        onActiveCalendarTabChange={onActiveCalendarTabChange}
                        onApplyFilter={onApplyFilter}
                        onSelectPreset={onSelectPreset}
                        onCustomRangeChange={onCustomRangeChange}
                        onComparingChange={onComparingChange}
                        onComparisonTypeChange={onComparisonTypeChange}
                        onCustomCompareRangeChange={onCustomCompareRangeChange}
                        presetSearchTerm={presetSearchTerm}
                        onPresetSearchChange={onPresetSearchChange}
                        filteredPresets={filteredPresets}
                        onClose={() => onOpenChange(false)}
                        isMobileViewport={isMobileViewport}
                    />
                )}
            </PopoverContent>
        </Popover>
    )
}
