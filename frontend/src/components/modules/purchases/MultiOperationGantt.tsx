"use client"

import { useState, useMemo, useRef, ElementType } from "react"
import { ImportOperation } from "@/api/purchase"
import { cn } from "@/lib/utils"
import { 
    Calendar as CalendarIcon, 
    Ship, 
    CheckCircle2, 
    Clock, 
    ArrowUpRight,
    Filter,
    Plus,
    Factory,
    Box,
    ClipboardList,
    Handshake,
    Navigation,
    Landmark,
    Eye,
    EyeOff,
    Archive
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
        bgClass: 'bg-slate-400/80 dark:bg-slate-500/80',
        textClass: 'text-slate-900 dark:text-slate-100',
        borderClass: 'border-slate-500',
        dotClass: 'bg-slate-500'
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
    const containerRef = useRef<HTMLDivElement>(null)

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
            gStart = addDays(earliestDate, -3)
            const gEnd = addDays(latestDate, 4)
            tDays = Math.max(30, daysDiff(gEnd, gStart))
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

    return (
        <div className="bg-white text-foreground border border-border rounded-lg shadow-2xs overflow-hidden font-sans">
            
            {/* ── Top Header Bar (Padrão Pareto 2.0: bg-slate-50/60 border-b border-border) ── */}
            <div className="px-4 py-3 bg-slate-50/60 border-b border-border flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-white border border-border flex items-center justify-center text-muted-foreground shadow-2xs">
                        <CalendarIcon className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold tracking-tight text-foreground font-display flex items-center gap-2">
                            <span>Cronograma de Importação</span>
                            {!showInactive && activeCount < totalCount && (
                                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                    Ativos em trânsito
                                </span>
                            )}
                        </h2>
                        <p className="text-[11px] text-muted-foreground font-mono">
                            {parsedOps.length} {parsedOps.length === 1 ? 'operação exibida' : 'operações exibidas'} · {activeCount} ativas · {totalCount} no total
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    
                    {/* Active vs All Inactive Switch */}
                    <button
                        type="button"
                        onClick={() => setShowInactive(!showInactive)}
                        className={cn(
                            "h-7.5 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs",
                            showInactive 
                                ? "bg-primary/10 text-primary border-primary/30 font-semibold" 
                                : "bg-card border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                        )}
                        title={showInactive ? "Mostrando todas as operações (inclui entregues)" : "Mostrando apenas operações ativas em trânsito"}
                    >
                        {showInactive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{showInactive ? 'Ver Todos (com inativos)' : 'Apenas Ativos'}</span>
                    </button>

                    {/* Time Scale Segmented Controls */}
                    <div className="flex items-center p-0.5 rounded-lg bg-muted/40 border border-border text-xs">
                        <button
                            type="button"
                            onClick={() => setTimeScale('week')}
                            className={cn(
                                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer text-xs",
                                timeScale === 'week' ? "bg-card text-foreground font-semibold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            1 Sem
                        </button>
                        <button
                            type="button"
                            onClick={() => setTimeScale('month')}
                            className={cn(
                                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer text-xs",
                                timeScale === 'month' ? "bg-card text-foreground font-semibold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            1 Mês
                        </button>
                        <button
                            type="button"
                            onClick={() => setTimeScale('year')}
                            className={cn(
                                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer text-xs",
                                timeScale === 'year' ? "bg-card text-foreground font-semibold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            1 Ano
                        </button>
                        <button
                            type="button"
                            onClick={() => setTimeScale('full')}
                            className={cn(
                                "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer text-xs",
                                timeScale === 'full' ? "bg-card text-foreground font-semibold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            Completo
                        </button>
                    </div>

                    {onAddOperation && (
                        <button
                            type="button"
                            onClick={onAddOperation}
                            className="h-7.5 px-3 rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Nova Operação</span>
                        </button>
                    )}
                </div>
            </div>

            {/* ── Timeline Grid & Rows ── */}
            <div ref={containerRef} className="w-full overflow-x-auto relative no-scrollbar min-w-[760px] select-none bg-card">
                
                {/* 1. Month Row (Tier 1 Header) */}
                <div className="flex border-b border-border bg-muted/25 text-xs font-semibold font-display text-foreground select-none">
                    {monthGroups.map((group, idx) => (
                        <div
                            key={idx}
                            style={{ flex: `${group.count} 0 0%` }}
                            className="py-1.5 px-3 border-r border-border text-left truncate flex items-center gap-1.5 bg-muted/20"
                        >
                            <CalendarIcon className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="truncate">{group.label}</span>
                        </div>
                    ))}
                </div>

                {/* 2. Day Column Headers (Tier 2 Header) */}
                <div className="flex border-b border-border bg-muted/10">
                    {dayColumns.map((day, idx) => (
                        <div
                            key={idx}
                            className={cn(
                                "flex-1 py-2 px-0.5 text-center border-r border-border/40 shrink-0 min-w-[28px] transition-colors",
                                day.isWeekend ? "bg-muted/30" : "",
                                day.isToday ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold" : "text-muted-foreground"
                            )}
                        >
                            <span className="block text-xs font-semibold font-mono">{day.dayNum}</span>
                            <span className="block text-[9px] font-mono opacity-70 uppercase">{day.dayOfWeek}</span>
                        </div>
                    ))}
                </div>

                {/* 3. Timeline Body (Chronologically Ordered Rows) */}
                <div className="relative py-4 space-y-3.5 min-h-[160px]">
                    
                    {/* Background Vertical Gridlines */}
                    <div className="absolute inset-0 flex pointer-events-none">
                        {dayColumns.map((day, idx) => (
                            <div
                                key={idx}
                                className={cn(
                                    "flex-1 border-r border-border/30",
                                    day.isWeekend && "bg-muted/10"
                                )}
                            />
                        ))}
                    </div>

                    {/* Today Vertical Line Indicator */}
                    {todayPct >= 0 && todayPct <= 100 && (
                        <div
                            className="absolute top-0 bottom-0 w-px bg-rose-500 z-30 pointer-events-none shadow-xs"
                            style={{ left: `${todayPct}%` }}
                        >
                            <div className="absolute -top-1.5 -left-1.5 w-3 h-3 rounded-full bg-rose-500 border-2 border-card shadow-xs" />
                        </div>
                    )}

                    {/* Operation Rows (Chronological) */}
                    {parsedOps.length === 0 ? (
                        <div className="py-12 text-center text-xs text-muted-foreground relative z-10">
                            Nenhuma operação ativa encontrada no período. Clique em <strong>&quot;Ver Todos&quot;</strong> para ver o histórico anual.
                        </div>
                    ) : (
                        parsedOps.map(({ operation, startDate, endDate, totalOpDays, phaseSegments, currentPhase, activeIdx, isInactive, progress, supplier }) => {
                            const isSelected = selectedId === operation.id
                            
                            // Pure integer days calculation relative to globalStart
                            const startDayOffset = daysDiff(startDate, globalStart)
                            const leftPct = (startDayOffset / totalDays) * 100
                            const widthPct = (totalOpDays / totalDays) * 100

                            const ActiveIcon = currentPhase.icon
                            const opTag = opSeqMap.get(operation.id) || (operation.invoice_number?.trim() || `#${operation.id.toString().padStart(3, '0')}`)

                            return (
                                <div key={operation.id} className="relative h-10.5 flex items-center z-20 group">
                                    
                                    {/* Operation Bar Container Snapped Exactly to Day Grid */}
                                    <div
                                        onClick={() => onSelectOperation?.(operation)}
                                        style={{
                                            left: `${leftPct}%`,
                                            width: `${widthPct}%`
                                        }}
                                        className={cn(
                                            "absolute h-10 rounded-lg border overflow-hidden cursor-pointer transition-all shadow-2xs group/bar",
                                            currentPhase.borderClass,
                                            isInactive && "opacity-60 grayscale-30 hover:opacity-100 transition-opacity",
                                            isSelected ? "ring-2 ring-primary/50 shadow-md" : "hover:shadow-sm"
                                        )}
                                        title={`${operation.name} — ${currentPhase.label} (${progress}%)`}
                                    >
                                        {/* ── Background: 100% Calendar-Aligned Multi-Color Spectrum Track ── */}
                                        <div className="absolute inset-0 flex w-full h-full pointer-events-none">
                                            {phaseSegments.map((seg) => {
                                                return (
                                                    <div
                                                        key={seg.phase.id}
                                                        style={{ flex: `${seg.widthPercent} 0 0%` }}
                                                        className={cn(
                                                            "h-full border-r border-black/15 dark:border-white/15 transition-all relative group/seg",
                                                            seg.phase.bgClass
                                                        )}
                                                        title={`${seg.phase.label}: ${seg.startDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} até ${seg.endDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} (${seg.durationDays}d)`}
                                                    >
                                                        {/* Active stage pulse highlight */}
                                                        {seg.isActive && !isInactive && (
                                                            <div 
                                                                className="absolute inset-0 bg-white/25 animate-pulse pointer-events-none"
                                                            />
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>

                                        {/* ── Foreground: Floating Content Layer ── */}
                                        <div className="relative z-10 flex items-center justify-between px-3 h-full w-full text-foreground">
                                            
                                            {/* Left: Dynamic Icon, Tag & Name */}
                                            <div className="flex items-center gap-2 min-w-0 pr-2">
                                                <div className="w-6 h-6 rounded-md bg-white/95 dark:bg-zinc-900/95 border border-border/80 flex items-center justify-center shrink-0 shadow-2xs">
                                                    <ActiveIcon 
                                                        className="w-3.5 h-3.5"
                                                        style={{ color: currentPhase.colorHex }}
                                                    />
                                                </div>
                                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/95 dark:bg-zinc-900/95 border border-border/80 text-foreground shrink-0 shadow-2xs">
                                                    {opTag}
                                                </span>
                                                <span className="font-semibold text-xs truncate font-display text-zinc-950 dark:text-white bg-white/60 dark:bg-zinc-950/60 px-1.5 py-0.5 rounded backdrop-blur-2xs">
                                                    {operation.name}
                                                </span>
                                            </div>

                                            {/* Right: Stage Badge, Progress & Factory */}
                                            <div className="flex items-center gap-2 shrink-0">
                                                {/* Active Stage Badge */}
                                                <div className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/95 dark:bg-zinc-900/95 border border-border/80 text-foreground shadow-2xs">
                                                    <span 
                                                        className="w-1.5 h-1.5 rounded-full" 
                                                        style={{ backgroundColor: currentPhase.colorHex }}
                                                    />
                                                    <span className="truncate max-w-[85px]">
                                                        {isInactive ? 'Concluído' : currentPhase.label}
                                                    </span>
                                                </div>

                                                {/* Progress Pill */}
                                                <div className="flex items-center gap-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/95 dark:bg-zinc-900/95 border border-border/80 text-foreground shadow-2xs">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                    <span>{activeIdx + 1}/8</span>
                                                </div>

                                                {/* Supplier Tag */}
                                                <div className="hidden md:flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-white/95 dark:bg-zinc-900/95 border border-border/80 text-muted-foreground truncate max-w-[95px] shadow-2xs">
                                                    <Factory className="w-3 h-3 shrink-0 text-muted-foreground" />
                                                    <span className="truncate">{supplier}</span>
                                                </div>
                                            </div>

                                        </div>
                                    </div>

                                </div>
                            )
                        })
                    )}
                </div>

            </div>

            {/* ── Bottom Timeline Legend Bar ── */}
            <div className="px-4 py-2.5 bg-muted/10 border-t border-border flex items-center justify-between text-[11px] font-mono text-muted-foreground flex-wrap gap-3">
                
                {/* Multi-stage process legend */}
                <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[10px] font-semibold uppercase text-muted-foreground mr-1">Fases:</span>
                    {PHASES.map((stg) => (
                        <div key={stg.id} className="flex items-center gap-1 text-[10px]">
                            <span 
                                className="w-2 h-2 rounded-full shrink-0" 
                                style={{ backgroundColor: stg.colorHex }}
                            />
                            <span>{stg.label}</span>
                        </div>
                    ))}
                </div>

                <div className="flex items-center gap-4 text-[10px]">
                    <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span>Hoje</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded bg-muted/30 border border-border" />
                        <span>Fim de Semana</span>
                    </span>
                </div>
            </div>

        </div>
    )
}
