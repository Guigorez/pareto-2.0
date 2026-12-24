import { Input } from "@/components/ui/input"
import React, { useState, useMemo } from "react"
import { Calendar as CalendarIcon, ChevronDown, Search, Check, X } from "lucide-react"
import { DateRange } from "react-day-picker"
import { ptBR } from "date-fns/locale"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Calendar } from "@/components/ui/calendar"
import styles from "./DateFilterPopover.module.css"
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

const auroraCalendarClassNames: NonNullable<
    React.ComponentProps<typeof Calendar>["classNames"]
> = {
    root: styles.calendarRoot,
    months: styles.months,
    month: styles.month,
    nav: styles.nav,
    button_previous: styles.navButton,
    button_next: styles.navButton,
    chevron: styles.chevron,
    month_caption: styles.monthCaption,
    caption_label: styles.captionLabel,
    month_grid: styles.monthGrid,
    weekdays: styles.weekdays,
    weekday: styles.weekday,
    weeks: styles.weeks,
    week: styles.week,
    day: styles.day,
    day_button: styles.dayButton,
    range_start: styles.rangeStart,
    range_middle: styles.rangeMiddle,
    range_end: styles.rangeEnd,
    today: styles.today,
    outside: styles.outside,
    disabled: styles.disabled,
    hidden: styles.hidden,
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
        <div className={cn(styles.root, isMobileViewport && styles.sheetRoot)}>
            {isMobileViewport && (
                <div className={styles.sheetTop}>
                    <span className={styles.sheetTopTitle}>Período</span>
                    <BareButton
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar seletor de datas"
                        className={styles.sheetClose}
                    >
                        <X className="size-4" aria-hidden="true" />
                    </BareButton>
                </div>
            )}
            <div className={cn(styles.body, isMobileViewport && styles.sheetBody)}>
                {/* Left sidebar: Search Input + Presets List + Compare Toggle */}
                <aside className={styles.sidebar}>
                    <div className={styles.sidebarTop}>
                        {/* Search Input Bar */}
                        <div className={styles.searchSection}>
                            <div className={styles.searchField}>
                                <Search className={styles.searchIcon} aria-hidden="true" />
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
                                    className={styles.searchInput}
                                />
                            </div>
                        </div>

                        {/* Presets List */}
                        <div className={styles.presets}>
                            {filteredPresets.map((preset) => {
                                const isSelected = draftDateFilter === preset.key
                                return (
                                    <BareButton
                                        key={preset.key}
                                        type="button"
                                        onClick={() => handleSelectDraftPreset(preset)}
                                        className={cn(
                                            styles.preset,
                                            isSelected && styles.presetSelected,
                                            preset.parsed && !isSelected && styles.presetParsed,
                                        )}
                                    >
                                        <span className={styles.presetText}>
                                            <span className={styles.presetLabel}>{preset.label}</span>
                                            {preset.description && (
                                                <span className={styles.presetDescription}>
                                                    {preset.description}
                                                </span>
                                            )}
                                        </span>
                                        {isSelected && (
                                            <Check className={styles.presetCheck} aria-hidden="true" />
                                        )}
                                    </BareButton>
                                )
                            })}
                            {filteredPresets.length === 0 && (
                                <div className={styles.emptyState}>
                                    Nenhum período encontrado
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Comparative Mode Toggle & Options */}
                    <div className={styles.compareSection}>
                        <div className={styles.compareToggle}>
                            <span className={styles.compareLabel}>Comparar</span>
                            <Switch
                                checked={draftIsComparing}
                                onCheckedChange={setDraftIsComparing}
                                className="data-[state=checked]:bg-[var(--aurora-purple)] data-[state=unchecked]:bg-[var(--aurora-neutral)] data-[state=unchecked]:border-[var(--aurora-line)] focus-visible:ring-[var(--aurora-tint)]"
                            />
                        </div>

                        {draftIsComparing && (
                            <div className={styles.compareOptions}>
                                <BareButton
                                    type="button"
                                    onClick={() => setDraftComparisonType("previous_period")}
                                    className={cn(
                                        styles.compareOption,
                                        draftComparisonType === "previous_period" && styles.compareOptionActive,
                                    )}
                                >
                                    Período anterior
                                </BareButton>
                                <BareButton
                                    type="button"
                                    onClick={() => setDraftComparisonType("same_period_last_year")}
                                    className={cn(
                                        styles.compareOption,
                                        draftComparisonType === "same_period_last_year" && styles.compareOptionActive,
                                    )}
                                >
                                    Ano anterior (YoY)
                                </BareButton>
                            </div>
                        )}
                    </div>
                </aside>

                {/* Right side: Calendar & Tabs */}
                <section className={cn(styles.calendarPane, !isMobileViewport && styles.calendarPaneDesktop)}>
                    {draftIsComparing && (
                        <div className={styles.compareTabs}>
                            <SegmentedControl
                                size="xs"
                                layoutId="sales-date-compare-tab"
                                className="max-w-full border border-[var(--aurora-line)] bg-[var(--aurora-neutral)] text-[var(--aurora-muted)]"
                                itemClassName="max-sm:px-1.5"
                                items={[
                                    {
                                        id: "primary",
                                        label: isMobileViewport ? "Principal" : "Período Principal",
                                        selectedClassName: "text-[var(--aurora-ink)]",
                                        inactiveClassName: "text-[var(--aurora-muted)] hover:text-[var(--aurora-ink)]",
                                        indicatorClassName: "bg-[var(--aurora-canvas)] ring-[var(--aurora-line)]",
                                    },
                                    {
                                        id: "compare",
                                        label: isMobileViewport ? "Comparação" : "Período de Comparação",
                                        selectedClassName: "text-[var(--aurora-ink)]",
                                        inactiveClassName: "text-[var(--aurora-muted)] hover:text-[var(--aurora-ink)]",
                                        indicatorClassName: "bg-[var(--aurora-canvas)] ring-[var(--aurora-line)]",
                                    },
                                ]}
                                value={draftActiveCalendarTab}
                                onChange={handleTabChange}
                            />
                        </div>
                    )}

                    <div className={styles.calendarWrap}>
                        <div
                            key={draftActiveCalendarTab}
                            className={styles.calendarStage}
                        >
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
                                    className={styles.calendar}
                                    classNames={auroraCalendarClassNames}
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
                                    className={styles.calendar}
                                    classNames={auroraCalendarClassNames}
                                />
                            )}
                        </div>
                    </div>
                </section>
            </div>

            {/* Footer Controls */}
            <div className={styles.footer}>
                <div className={styles.footerSummary}>
                    <span className={styles.footerDate} title={draftFooterDisplay}>
                        {draftFooterDisplay}
                    </span>
                </div>
                <div className={styles.footerActions}>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        className={styles.cancelButton}
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleApply}
                        className={styles.applyButton}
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
    const panel = open ? (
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
    ) : null

    const trigger = (
        <Button
            size={size}
            variant="outline"
            title={triggerDateDisplay}
            className={cn(
                "col-span-2 sm:col-span-1 w-full sm:w-auto min-w-0 max-w-full justify-start gap-2 max-md:h-11 max-md:min-h-11 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] focus-visible:ring-[var(--aurora-tint)] dark:border-[var(--aurora-line)] dark:bg-[var(--aurora-canvas)] dark:text-[var(--aurora-ink)] dark:hover:bg-[var(--aurora-hover)] data-[state=open]:bg-[var(--aurora-hover)] dark:data-[state=open]:bg-[var(--aurora-hover)]",
                isComparing && "border-[var(--aurora-purple)] bg-[var(--aurora-tint)] ring-1 ring-[var(--aurora-tint)] hover:bg-[var(--aurora-tint)] dark:border-[var(--aurora-purple)] dark:bg-[var(--aurora-tint)] dark:hover:bg-[var(--aurora-tint)]",
            )}
        >
            <CalendarIcon className="w-3.5 h-3.5 shrink-0 text-[var(--aurora-purple)]" />
            <span className="min-w-0 truncate">{triggerDateDisplay}</span>
            <ChevronDown className="size-3.5 opacity-60 shrink-0 ml-auto sm:ml-0.5" aria-hidden="true" />
        </Button>
    )

    if (isMobileViewport) {
        return (
            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetTrigger asChild>{trigger}</SheetTrigger>
                <SheetContent side="bottom" showCloseButton={false} className={styles.sheetContent}>
                    <SheetHeader className="sr-only">
                        <SheetTitle>Selecionar período</SheetTitle>
                        <SheetDescription>
                            Escolha um período, pesquise uma data ou configure a comparação.
                        </SheetDescription>
                    </SheetHeader>
                    {panel}
                </SheetContent>
            </Sheet>
        )
    }

    return (
        <Popover open={open} onOpenChange={onOpenChange}>
            <PopoverTrigger asChild>{trigger}</PopoverTrigger>
            <PopoverContent
                side="bottom"
                align="start"
                sideOffset={8}
                collisionPadding={16}
                className={cn(
                    "w-auto max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-2rem)] overflow-y-auto overflow-x-hidden p-0 rounded-[18px] border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] shadow-[0_24px_60px_-24px_rgba(39,35,54,0.32)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)]",
                    styles.popoverContent,
                )}
            >
                {panel}
            </PopoverContent>
        </Popover>
    )
}
