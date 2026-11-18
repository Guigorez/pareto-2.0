"use client"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useState, useMemo, ElementType } from "react"
import Link from "next/link"
import { ImportOperation } from "@/api/purchase"
import { cn } from "@/lib/utils"
import { BareButton, Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { 
    Ship, 
    CheckCircle2, 
    DollarSign,
    CalendarDays,
    Plus,
    Factory,
    Box,
    ClipboardList,
    Handshake,
    Navigation,
    Landmark,
    Eye,
    EyeOff,
    ChevronDown,
    ChevronRight,
    ArrowUpRight
} from "lucide-react"

interface PhaseDefinition {
    id: string
    label: string
    stageNum: number
    fallbackDays: number
    icon: ElementType
    colorHex: string
    bgClass: string
    textClass: string
    borderClass: string
    dotClass: string
}

const PHASES: PhaseDefinition[] = [
    { 
        id: 'planning', 
        label: 'Planejamento', 
        stageNum: 1,
        fallbackDays: 7,
        icon: ClipboardList,
        colorHex: '#64748b',
        bgClass: 'bg-zinc-400/80 dark:bg-zinc-500/80',
        textClass: 'text-zinc-900 dark:text-zinc-100',
        borderClass: 'border-zinc-500',
        dotClass: 'bg-zinc-500'
    },
    { 
        id: 'negociacao', 
        label: 'Negociação', 
        stageNum: 2,
        fallbackDays: 14,
        icon: Handshake,
        colorHex: '#f59e0b',
        bgClass: 'bg-amber-400/85 dark:bg-amber-500/85',
        textClass: 'text-amber-950 dark:text-amber-100',
        borderClass: 'border-amber-500',
        dotClass: 'bg-amber-500'
    },
    { 
        id: 'fabricacao', 
        label: 'Fabricação', 
        stageNum: 3,
        fallbackDays: 30,
        icon: Factory,
        colorHex: '#f97316',
        bgClass: 'bg-orange-500/85 dark:bg-orange-500/85',
        textClass: 'text-orange-950 dark:text-orange-100',
        borderClass: 'border-orange-500',
        dotClass: 'bg-orange-500'
    },
    { 
        id: 'estufagem', 
        label: 'Estufagem', 
        stageNum: 4,
        fallbackDays: 5,
        icon: Box,
        colorHex: '#d97706',
        bgClass: 'bg-amber-600/85 dark:bg-amber-600/85',
        textClass: 'text-white dark:text-amber-100',
        borderClass: 'border-amber-600',
        dotClass: 'bg-amber-600'
    },
    { 
        id: 'embarcado', 
        label: 'Embarque', 
        stageNum: 5,
        fallbackDays: 5,
        icon: Ship,
        colorHex: '#0ea5e9',
        bgClass: 'bg-sky-400/85 dark:bg-sky-500/85',
        textClass: 'text-sky-950 dark:text-sky-100',
        borderClass: 'border-sky-500',
        dotClass: 'bg-sky-500'
    },
    { 
        id: 'transporte', 
        label: 'Transporte', 
        stageNum: 6,
        fallbackDays: 35,
        icon: Navigation,
        colorHex: '#3b82f6',
        bgClass: 'bg-blue-500/85 dark:bg-blue-500/85',
        textClass: 'text-white dark:text-blue-100',
        borderClass: 'border-blue-500',
        dotClass: 'bg-blue-500'
    },
    { 
        id: 'aduana', 
        label: 'Aduana', 
        stageNum: 7,
        fallbackDays: 14,
        icon: Landmark,
        colorHex: '#f43f5e',
        bgClass: 'bg-rose-500/85 dark:bg-rose-500/85',
        textClass: 'text-white dark:text-rose-100',
        borderClass: 'border-rose-500',
        dotClass: 'bg-rose-500'
    },
    { 
        id: 'entregue', 
        label: 'Entregue', 
        stageNum: 8,
        fallbackDays: 3,
        icon: CheckCircle2,
        colorHex: '#10b981',
        bgClass: 'bg-emerald-500/85 dark:bg-emerald-500/85',
        textClass: 'text-white dark:text-emerald-100',
        borderClass: 'border-emerald-500',
        dotClass: 'bg-emerald-500'
    },
]

// ── Pure Calendar Day Helpers for 100% Exact Grid Snapping ──
function parseDateOnly(val?: string | Date | null): Date {
    if (!val) {
        const now = new Date()
        return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
    }
    if (typeof val === 'string') {
        const cleanStr = val.split('T')[0]
        const parts = cleanStr.split('-')
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10)
            const month = parseInt(parts[1], 10) - 1
            const day = parseInt(parts[2], 10)
            return new Date(year, month, day, 0, 0, 0, 0)
        }
    }
    const d = new Date(val)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
}

function daysDiff(d1: Date, d2: Date): number {
    const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate())
    const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate())
    return Math.round((utc1 - utc2) / 86400000)
}

function addDays(d: Date, days: number): Date {
    const res = new Date(d)
    res.setDate(res.getDate() + days)
    return new Date(res.getFullYear(), res.getMonth(), res.getDate(), 0, 0, 0, 0)
}

interface MultiOperationGanttProps {
    operations: ImportOperation[]
    onSelectOperation?: (op: ImportOperation) => void
    onAddOperation?: () => void
    selectedId?: number | null
}

export function MultiOperationGantt({
    operations = [],
    onSelectOperation,
    onAddOperation,
    selectedId
}: MultiOperationGanttProps) {
    const [timeScale, setTimeScale] = useState<'week' | 'month' | 'year' | 'full'>('month')
    const [showInactive, setShowInactive] = useState(false)

    // Sequential tag map (#001, #002, #003...) with fallback to custom invoice_number
    const opSeqMap = useMemo(() => {
        const sorted = [...operations].sort((a, b) => {
            const dateA = a.created_at ? new Date(a.created_at).getTime() : a.id;
            const dateB = b.created_at ? new Date(b.created_at).getTime() : b.id;
            return dateA - dateB || a.id - b.id;
        });
        const map = new Map<number, string>();
        sorted.forEach((op, idx) => {
            const seqTag = `#${(idx + 1).toString().padStart(3, '0')}`;
            const tag = op.invoice_number?.trim() ? op.invoice_number.trim() : seqTag;
            map.set(op.id, tag);
        });
        return map;
    }, [operations])

    // Global timeline calculations with exact integer calendar day alignment & chronological sorting
    const { globalStart, totalDays, parsedOps, activeCount, totalCount } = useMemo(() => {
        const today = parseDateOnly()

        if (operations.length === 0) {
            const start = addDays(today, -10)
            return { globalStart: start, totalDays: 35, parsedOps: [], activeCount: 0, totalCount: 0 }
        }

        let earliestDate = today
        let latestDate = today

        const parsed = operations.map(op => {
            const defaultStart = op.date_planning 
                ? parseDateOnly(op.date_planning) 
                : (op.created_at ? parseDateOnly(op.created_at) : today)

            // Calculate exact dates for each phase
            let cursorDate = defaultStart
            const phaseSegments: Array<{
                phase: PhaseDefinition
                startDate: Date
                endDate: Date
                durationDays: number
                widthPercent: number
                isPast: boolean
                isActive: boolean
                isFuture: boolean
            }> = []

            const statusKey = op.status?.toLowerCase() || 'planning'
            const activeIdx = Math.max(0, PHASES.findIndex(p => p.id === statusKey))
            const isInactive = statusKey === 'entregue' || statusKey === 'completed' || statusKey === 'archived'

            // Build chronological phase dates
            for (let i = 0; i < PHASES.length; i++) {
                const phase = PHASES[i]
                const dateField = `date_${phase.id}` as keyof ImportOperation
                const explicitDateStr = op[dateField] as string | undefined

                const pStart = cursorDate
                let pEnd: Date

                if (explicitDateStr) {
                    pEnd = parseDateOnly(explicitDateStr)
                    if (pEnd.getTime() <= pStart.getTime()) {
                        pEnd = addDays(pStart, Math.max(1, phase.fallbackDays))
                    }
                } else {
                    pEnd = addDays(pStart, phase.fallbackDays)
                }
                cursorDate = pEnd

                const durationDays = Math.max(1, daysDiff(pEnd, pStart))
                
                phaseSegments.push({
                    phase,
                    startDate: pStart,
                    endDate: pEnd,
                    durationDays,
                    widthPercent: 0,
                    isPast: i < activeIdx,
                    isActive: i === activeIdx,
                    isFuture: i > activeIdx
                })
            }

            const opStartDate = phaseSegments[0].startDate
            const opEndDate = phaseSegments[phaseSegments.length - 1].endDate
            const totalOpDays = Math.max(1, daysDiff(opEndDate, opStartDate))

            // Normalize segment widths
            phaseSegments.forEach(seg => {
                seg.widthPercent = (seg.durationDays / totalOpDays) * 100
            })

            if (opStartDate.getTime() < earliestDate.getTime()) earliestDate = opStartDate
            if (opEndDate.getTime() > latestDate.getTime()) latestDate = opEndDate

            const currentPhase = PHASES[activeIdx] || PHASES[0]
            const progress = Math.round(((activeIdx + 1) / PHASES.length) * 100)
            const supplier = op.containers?.[0]?.supplier || 'Ningbo Haus'

            return {
                operation: op,
                startDate: opStartDate,
                endDate: opEndDate,
                totalOpDays,
                phaseSegments,
                currentPhase,
                activeIdx,
                isInactive,
                progress,
                supplier
            }
        })

        // 1. Sort Chronologically (Earliest start date at the top)
        parsed.sort((a, b) => {
            return a.startDate.getTime() - b.startDate.getTime() || a.operation.id - b.operation.id
        })

        const totalCount = parsed.length
        const activeCount = parsed.filter(p => !p.isInactive).length

        // 2. Filter active vs all
        const filteredOps = showInactive ? parsed : parsed.filter(p => !p.isInactive)

        // 3. Determine view window based on timeScale
        let gStart: Date
        let tDays: number

        if (timeScale === 'week') {
            gStart = addDays(today, -3)
            tDays = 14
        } else if (timeScale === 'month') {
            gStart = addDays(today, -12)
            tDays = 32
        } else if (timeScale === 'year') {
            const currentYear = today.getFullYear()
            gStart = new Date(currentYear, 0, 1, 0, 0, 0, 0)
            const gEnd = new Date(currentYear, 11, 31, 0, 0, 0, 0)
            tDays = Math.max(365, daysDiff(gEnd, gStart) + 1)
        } else {
            gStart = earliestDate
            const gEnd = addDays(latestDate, 1)
            tDays = Math.max(1, daysDiff(gEnd, gStart))
        }

        return {
            globalStart: gStart,
            totalDays: tDays,
            parsedOps: filteredOps,
            activeCount,
            totalCount
        }
    }, [operations, timeScale, showInactive])

    // Generate individual day columns (snapped integer days)
    const dayColumns = useMemo(() => {
        const days: { date: Date; dayNum: number; dayOfWeek: string; isWeekend: boolean; isToday: boolean }[] = []
        const today = parseDateOnly()
        const dayNames = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

        for (let i = 0; i < totalDays; i++) {
            const d = addDays(globalStart, i)
            const isWeekend = d.getDay() === 0 || d.getDay() === 6
            const isToday = d.getTime() === today.getTime()

            days.push({
                date: d,
                dayNum: d.getDate(),
                dayOfWeek: dayNames[d.getDay()],
                isWeekend,
                isToday
            })
        }
        return days
    }, [globalStart, totalDays])

    // Generate month groups for Tier 1 header
    const monthGroups = useMemo(() => {
        const groups: { monthKey: string; label: string; count: number; startIndex: number }[] = []
        dayColumns.forEach((day, idx) => {
            const monthKey = `${day.date.getFullYear()}-${day.date.getMonth()}`
            const lastGroup = groups[groups.length - 1]
            if (lastGroup && lastGroup.monthKey === monthKey) {
                lastGroup.count++
            } else {
                const rawMonthName = day.date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
                const label = rawMonthName.charAt(0).toUpperCase() + rawMonthName.slice(1)
                groups.push({
                    monthKey,
                    label,
                    count: 1,
                    startIndex: idx,
                })
            }
        })
        return groups
    }, [dayColumns])

    // Today marker position % (centered on today column)
    const todayPct = useMemo(() => {
        const today = parseDateOnly()
        const diff = daysDiff(today, globalStart)
        return ((diff + 0.5) / totalDays) * 100
    }, [globalStart, totalDays])

    const hasVisibleToday = todayPct >= 0 && todayPct <= 100
    const hasVisibleWeekend = dayColumns.some((day) => day.isWeekend)

    return (
        <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 overflow-hidden font-sans">
            
            {/* ── Top Header Bar ── */}
            <div className="px-3.5 py-3 sm:px-6 sm:py-3.5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                        <span>Cronograma de importação</span>
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                        {parsedOps.length} {parsedOps.length === 1 ? 'operação exibida' : 'operações exibidas'} · {activeCount} ativas · {totalCount} no total
                    </p>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        {/* Active vs All Inactive Switch */}
                        <Button
                            type="button"
                            variant={showInactive ? "secondary" : "outline"}
                            size="sm"
                            onClick={() => setShowInactive(!showInactive)}
                            className="flex-1 sm:flex-none"
                            title={showInactive ? "Mostrando todas as operações (inclui entregues)" : "Mostrando apenas operações ativas em trânsito"}
                        >
                            {showInactive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{showInactive ? 'Ver todos (com inativos)' : 'Apenas ativos'}</span>
                        </Button>

                        {onAddOperation && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={onAddOperation}
                                className="sm:order-last"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Nova Operação</span>
                            </Button>
                        )}
                    </div>

                    {/* Time Scale Segmented Controls */}
                    <SegmentedControl<'week' | 'month' | 'year' | 'full'>
                        size="sm"
                        value={timeScale}
                        onChange={setTimeScale}
                        className="w-full sm:w-auto [&>div]:flex-1 sm:[&>div]:flex-none"
                        itemClassName="w-full sm:w-auto px-2 sm:px-3"
                        items={[
                            { id: 'week', label: '1 Sem' },
                            { id: 'month', label: '1 Mês' },
                            { id: 'year', label: '1 Ano' },
                            { id: 'full', label: 'Completo' },
                        ]}
                    />
                </div>
            </div>

            {/* Timeline: a fixed operation column and a scrollable calendar share one grid. */}
            <div className="w-full overflow-x-auto">
                <div className="min-w-[680px] sm:min-w-[760px]" style={{ width: `max(100%, ${224 + totalDays * (totalDays > 100 ? 8 : 30)}px)` }}>
                    <div className="flex border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40">
                        <div className="sticky left-0 z-20 w-36 sm:w-56 shrink-0 border-r border-zinc-200 bg-zinc-50 px-2.5 sm:px-4 py-2 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                            Operação
                        </div>
                        <div className="flex min-w-0 flex-1">
                            {monthGroups.map((group) => (
                                <div key={group.monthKey} style={{ flex: `${group.count} 0 0%` }} className="overflow-hidden border-r border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
                                    <span className="block truncate">{group.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="flex border-b border-zinc-200 bg-zinc-50/30 dark:border-zinc-800 dark:bg-zinc-900/20">
                        <div className="sticky left-0 z-20 w-36 sm:w-56 shrink-0 border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900" />
                        <div className="flex min-w-0 flex-1">
                            {dayColumns.map((day, idx) => (
                                <div key={idx} className={cn(
                                    "min-w-0 flex-1 border-r border-zinc-200/50 py-2 text-center dark:border-zinc-800/50",
                                    day.isWeekend && "bg-zinc-100/60 dark:bg-zinc-900/40",
                                    day.isToday ? "font-semibold text-amber-700 dark:text-amber-400" : "text-zinc-500 dark:text-zinc-400"
                                )}>
                                    <span className="block truncate font-mono text-[11px] tabular-nums">{totalDays > 100 && day.dayNum !== 1 && !day.isToday ? '' : day.dayNum}</span>
                                    <span className="block text-[10px]">{totalDays > 100 ? '\u00a0' : day.dayOfWeek}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    {parsedOps.length === 0 ? (
                        <div className="px-4 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                            Nenhuma operação ativa encontrada. Use <strong className="font-medium">Ver todos</strong> para consultar as demais operações.
                        </div>
                    ) : (
                        <div className="relative">
                            {parsedOps.map(({ operation, phaseSegments, currentPhase, isInactive }) => {
                                const isSelected = selectedId === operation.id
                                const opTag = opSeqMap.get(operation.id) || `#${operation.id.toString().padStart(3, '0')}`
                                const items = operation.containers?.flatMap((container) => container.items ?? []) ?? []
                                const quantity = items.reduce((total, item) => total + (item.quantity ?? 0), 0)
                                const volume = items.reduce((total, item) => total + (item.total_cbm ?? 0), 0)
                                const cif = operation.containers?.reduce((total, container) => total + (container.final_total_cost || container.total_cif || 0), 0) ?? 0
                                const fob = operation.containers?.reduce((total, container) => total + (container.total_products_value || 0), 0) ?? 0
                                const di = operation.containers?.reduce((total, container) => total + (container.total_di_taxes || 0), 0) ?? 0
                                const handling = operation.containers?.reduce((total, container) => total + (container.total_handling || 0), 0) ?? 0
                                const weight = items.reduce((total, item) => total + (item.total_gross_weight ?? 0), 0)
                                const dateLabel = (value?: string | null) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : 'A definir'
                                return (
                                    <div key={operation.id}>
                                    <div className={cn(
                                        "group flex h-16 w-full border-b border-zinc-300 text-left transition-colors dark:border-zinc-700 hover:bg-zinc-50 dark:border-zinc-800/80 dark:hover:bg-zinc-900/50",
                                        isSelected && "bg-zinc-100/70 dark:bg-zinc-800/40"
                                    )}>
                                        <div className={cn("sticky left-0 z-20 flex w-36 sm:w-56 shrink-0 items-center gap-1.5 sm:gap-2 border-r border-zinc-200 bg-white px-2 sm:px-3 group-hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#131316] dark:group-hover:bg-zinc-900", isSelected && "bg-zinc-100 dark:bg-zinc-800")}>
                                            <BareButton type="button" onClick={() => onSelectOperation?.(operation)} aria-expanded={isSelected} aria-label={`${isSelected ? 'Recolher' : 'Expandir'} detalhes de ${operation.name}`} className="rounded p-1 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-zinc-800">
                                                {isSelected ? <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" /> : <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />}
                                            </BareButton>
                                            <span className="flex min-w-0 flex-1 flex-col justify-center">
                                                <Link href={`/compras/planejamento?operationId=${operation.id}`} className="flex min-w-0 items-center gap-1 truncate text-xs font-semibold text-zinc-900 hover:underline dark:text-zinc-100"><span className="truncate">{operation.name}</span><ArrowUpRight aria-hidden="true" className="h-3 w-3 shrink-0 text-zinc-400" /></Link>
                                                <span className="mt-1 truncate text-[11px] text-zinc-500 dark:text-zinc-400"><span className="font-mono">{opTag}</span> · {isInactive ? 'Concluído' : currentPhase.label}</span>
                                            </span>
                                        </div>
                                        <BareButton type="button" onClick={() => onSelectOperation?.(operation)} aria-label={`${isSelected ? 'Recolher' : 'Expandir'} cronograma de ${operation.name}`} className="relative min-w-0 flex-1 overflow-hidden focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-indigo-500">
                                            <div className="absolute inset-0 flex" aria-hidden="true">
                                                {dayColumns.map((day, idx) => <div key={idx} className={cn("flex-1 border-r border-zinc-200/40 dark:border-zinc-800/50", day.isWeekend && "bg-zinc-100/40 dark:bg-zinc-900/20")} />)}
                                            </div>
                                            {phaseSegments.map((seg) => {
                                                const segmentStart = (daysDiff(seg.startDate, globalStart) / totalDays) * 100
                                                const segmentEnd = (daysDiff(seg.endDate, globalStart) / totalDays) * 100
                                                const visibleStart = Math.max(0, segmentStart)
                                                const visibleEnd = Math.min(100, segmentEnd)
                                                if (visibleEnd <= visibleStart) return null
                                                return (
                                                    <div key={seg.phase.id} title={`${seg.phase.label}: ${seg.startDate.toLocaleDateString('pt-BR')} até ${seg.endDate.toLocaleDateString('pt-BR')} (${seg.durationDays} dias)`} className="absolute top-4 flex h-8 items-center overflow-hidden rounded-md border px-2 text-[11px] font-medium" style={{ left: `${visibleStart}%`, width: `${visibleEnd - visibleStart}%`, backgroundColor: `color-mix(in srgb, ${seg.phase.colorHex} 14%, var(--background))`, borderColor: `color-mix(in srgb, ${seg.phase.colorHex} 42%, var(--background))`, color: seg.phase.colorHex }}>
                                                        <span className="truncate">{seg.phase.label}</span>
                                                    </div>
                                                )
                                            })}
                                            {todayPct >= 0 && todayPct <= 100 && <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-amber-500" style={{ left: `${todayPct}%` }} />}
                                        </BareButton>
                                    </div>
                                    {isSelected && (
                                        <div className="border-b border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 sm:p-5">
                                            <div className="grid gap-3 md:grid-cols-3">
                                                <section className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#131316]">
                                                    <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"><DollarSign className="h-3.5 w-3.5" />Composição de custos</h3>
                                                    <dl className="space-y-2 text-xs">
                                                        {[["FOB Produtos", `$ ${fob.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`], ["Custo CIF Projetado", `R$ ${cif.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`], ["Impostos DI Estimados", `R$ ${di.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`], ["Taxas Locais & Handling", `R$ ${handling.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-zinc-100 pb-1.5 last:border-0 dark:border-zinc-800"><dt className="text-zinc-500 dark:text-zinc-400">{label}</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{value}</dd></div>)}
                                                    </dl>
                                                </section>
                                                <section className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#131316]">
                                                    <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"><Box className="h-3.5 w-3.5" />Carga & cubagem</h3>
                                                    <dl className="space-y-2 text-xs">
                                                        {[["Contêineres", `${operation.containers?.length || 1}x ${operation.container_type || '40HQ'}`], ["Total de peças", `${quantity.toLocaleString('pt-BR')} unidades`], ["Volume total (CBM)", `${volume.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m³`], ["Peso bruto (GW)", `${weight.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-zinc-100 pb-1.5 last:border-0 dark:border-zinc-800"><dt className="text-zinc-500 dark:text-zinc-400">{label}</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{value}</dd></div>)}
                                                    </dl>
                                                </section>
                                                <section className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-[#131316]">
                                                    <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"><CalendarDays className="h-3.5 w-3.5" />Prazos do cronograma</h3>
                                                    <dl className="space-y-2 text-xs">
                                                        {[["Fabricação", operation.date_fabricacao], ["Estufagem & Saldo", operation.date_estufagem], ["Embarque (ETD)", operation.date_embarcado], ["Chegada (ETA)", operation.date_aduana], ["Previsão CD", operation.date_entregue]].map(([label, date]) => <div key={label as string} className="flex justify-between gap-3 border-b border-zinc-100 pb-1.5 last:border-0 dark:border-zinc-800"><dt className="text-zinc-500 dark:text-zinc-400">{label}</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{dateLabel(date as string | null | undefined)}</dd></div>)}
                                                    </dl>
                                                </section>
                                            </div>
                                            <section className="mt-3 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#131316]">
                                                <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800"><h3 className="flex items-center gap-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100"><Factory className="h-3.5 w-3.5 text-zinc-500" />Produtos do contêiner ({items.length} SKUs cadastrados)</h3><span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">{quantity.toLocaleString('pt-BR')} peças · {volume.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m³</span></div>
                                                <div className="overflow-x-auto"><Table className="w-full min-w-[760px] text-left text-xs"><TableHeader className="border-b border-zinc-200 bg-zinc-50 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400"><TableRow><TableHead className="px-4 py-2">SKU / Modelo</TableHead><TableHead className="px-3 py-2">Descrição do produto</TableHead><TableHead className="px-3 py-2 text-right">Qtd (un)</TableHead><TableHead className="px-3 py-2 text-right">Caixas (CTN)</TableHead><TableHead className="px-3 py-2 text-right">FOB Unit (USD)</TableHead><TableHead className="px-3 py-2 text-right">Total FOB (USD)</TableHead><TableHead className="px-3 py-2 text-right">Volume (m³)</TableHead><TableHead className="px-4 py-2 text-right">Peso (kg)</TableHead></TableRow></TableHeader><TableBody className="divide-y divide-zinc-100 dark:divide-zinc-800">{items.length === 0 ? <TableRow><TableCell colSpan={8} className="px-4 py-5 text-center text-zinc-500 dark:text-zinc-400">Nenhum item cadastrado nesta operação.</TableCell></TableRow> : items.map((item, index) => <TableRow key={`${item.id}-${index}`} className="text-zinc-700 dark:text-zinc-300"><TableCell className="px-4 py-2 font-mono">{item.product_sku || '—'}</TableCell><TableCell className="px-3 py-2 font-medium">{item.product_name}</TableCell><TableCell className="px-3 py-2 text-right font-mono tabular-nums">{item.quantity.toLocaleString('pt-BR')}</TableCell><TableCell className="px-3 py-2 text-right font-mono tabular-nums">{(item.carton_quantity || item.quantity).toLocaleString('pt-BR')}</TableCell><TableCell className="px-3 py-2 text-right font-mono tabular-nums">$ {item.unit_fob.toFixed(2)}</TableCell><TableCell className="px-3 py-2 text-right font-mono tabular-nums">$ {(item.total_fob || item.quantity * item.unit_fob).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell><TableCell className="px-3 py-2 text-right font-mono tabular-nums">{(item.total_cbm || 0).toFixed(2)}</TableCell><TableCell className="px-4 py-2 text-right font-mono tabular-nums">{(item.total_gross_weight || 0).toFixed(1)}</TableCell></TableRow>)}</TableBody></Table></div>
                                            </section>
                                        </div>
                                    )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Bottom Timeline Legend Bar ── */}
            <div className="px-4 py-2.5 sm:px-6 bg-zinc-50/50 dark:bg-zinc-900/30 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 flex-wrap gap-3">
                
                {/* Multi-stage process legend */}
                <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Fases:</span>
                    {PHASES.map((stg) => (
                        <div key={stg.id} className="flex items-center gap-1.5 text-[11px]">
                            <span 
                                className="w-2 h-2 rounded-full shrink-0" 
                                style={{ backgroundColor: stg.colorHex }}
                            />
                            <span>{stg.label}</span>
                        </div>
                    ))}
                </div>

                {(hasVisibleToday || hasVisibleWeekend) && (
                    <div className="flex items-center gap-4 text-[11px]">
                        {hasVisibleToday && <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /><span>Hoje</span></span>}
                        {hasVisibleWeekend && <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700" /><span>Fim de semana</span></span>}
                    </div>
                )}
            </div>

        </div>
    )
}
