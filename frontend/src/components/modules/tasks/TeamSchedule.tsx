import React, { useState, useMemo } from 'react';
import { Task, CalendarEvent } from "./types"
import { format, addDays, differenceInMinutes, startOfDay, endOfDay, parseISO, isSameDay, addHours, addMinutes } from "date-fns"
import { ptBR } from "date-fns/locale"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, RotateCcw } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"

interface TeamScheduleProps {
    tasks: Task[]
    events: CalendarEvent[]
    onTaskClick?: (task: Task) => void
    onEventClick?: (event: CalendarEvent) => void
}

const TeamSchedule = ({ tasks, events, onTaskClick, onEventClick }: TeamScheduleProps) => {
    // State for the selected date (Day View)
    const [currentDate, setCurrentDate] = useState(() => new Date())

    // Navigation Handlers
    const handlePrevDay = () => setCurrentDate(prev => addDays(prev, -1))
    const handleNextDay = () => setCurrentDate(prev => addDays(prev, 1))
    const handleToday = () => setCurrentDate(new Date())

    // Generate 24 hours for the current date
    const hours = useMemo(() => {
        const start = startOfDay(currentDate)
        return Array.from({ length: 24 }, (_, i) => {
            const hour = addHours(start, i)
            return {
                date: hour,
                label: format(hour, 'HH:mm'),
                hourNum: i
            }
        })
    }, [currentDate])

    // Filter and Process Tasks for Hourly Layout
    const processedTasks = useMemo(() => {
        const toDate = (value: string) => {
            if (!value) return new Date()
            const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
            const normalized = isDateOnly
                ? `${value}T00:00:00`
                : value
            const parsed = new Date(normalized)
            if (!Number.isNaN(parsed.getTime())) return parsed
            return parseISO(normalized)
        }
        const dayStart = startOfDay(currentDate)
        const dayEnd = endOfDay(currentDate)

        // Filter tasks active on this day
        const dayTasks = tasks.map(t => {
            const startStr = t.startDate || t.dueDate || new Date().toISOString()
            const endStr = t.dueDate || startStr

            const startRaw = toDate(startStr)
            let endRaw = toDate(endStr)

            if (endRaw <= startRaw) endRaw = addMinutes(startRaw, 60)

            return {
                ...t,
                _start: startRaw,
                _end: endRaw,
                _kind: 'task' as const,
            }
        })

        const dayEvents = events.map(e => {
            const startRaw = toDate(e.startDate)
            let endRaw = toDate(e.endDate)

            if (endRaw <= startRaw) endRaw = addMinutes(startRaw, 60)

            return {
                id: `event_${e.id}`,
                title: e.title,
                description: e.description,
                assignees: [],
                priority: 'medium',
                _start: startRaw,
                _end: endRaw,
                _kind: 'event' as const,
                _event: e,
            }
        })

        const dayItems = [...dayTasks, ...dayEvents]
            .map((item) => {
                if (item._end <= item._start) {
                    return { ...item, _end: addMinutes(item._start, 60) }
                }
                return item
            })
            .filter((t) => {
                // Ensure date overlaps
                return t._start <= dayEnd && t._end >= dayStart
            })

        // Sort by start time
        dayItems.sort((a, b) => a._start.getTime() - b._start.getTime())

        // Packing Algorithm for Rows (to avoid overlap)
        const rows: Array<typeof dayItems[0]>[] = []

        dayItems.forEach(task => {
            let placed = false
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i]
                // Check overlap
                const hasOverlap = row.some(rowTask => {
                    return task._start < rowTask._end && task._end > rowTask._start
                })

                if (!hasOverlap) {
                    row.push(task)
                    placed = true
                    break
                }
            }
            if (!placed) {
                rows.push([task])
            }
        })

        return rows
    }, [tasks, events, currentDate])

    // Constants
    const TOTAL_MINUTES = 24 * 60
    const LANE_HEIGHT = 56
    const LANE_GAP = 8
    const COL_MIN_WIDTH = 60 // Wider columns

    // Helper to position tasks
    // We use percentages for horizontal position to match the grid
    const getTaskStyle = (task: any, laneIndex: number) => {
        const dayStart = startOfDay(currentDate)

        // Calculate minutes from start of day
        let startDiff = differenceInMinutes(task._start, dayStart)
        let endDiff = differenceInMinutes(task._end, dayStart)

        // Handle overlap with previous/next days
        if (startDiff < 0) startDiff = 0
        if (endDiff > TOTAL_MINUTES) endDiff = TOTAL_MINUTES

        let duration = endDiff - startDiff
        if (duration < 15) duration = 15 // Minimum visible width

        // Calculate percentages
        const leftPct = (startDiff / TOTAL_MINUTES) * 100
        const widthPct = (duration / TOTAL_MINUTES) * 100

        return {
            left: `${leftPct}%`,
            width: `${Math.max(widthPct, 0.5)}%`,
            top: `${laneIndex * (LANE_HEIGHT + LANE_GAP)}px`,
            height: `${LANE_HEIGHT}px`
        }
    }

    const getAccentColor = (task: any) => {
        if (task._kind === 'event') {
            if (task._event?.type === 'meeting') return 'bg-violet-500'
            if (task._event?.type === 'reminder') return 'bg-fuchsia-500'
            return 'bg-slate-500'
        }
        if (task.priority === 'urgent') return "bg-red-500"
        if (task.priority === 'high') return "bg-orange-500"
        if (task.priority === 'medium') return "bg-blue-500"
        if (task.priority === 'low') return "bg-emerald-500"
        return "bg-slate-500"
    }

    return (
        <div className="w-full h-full bg-white dark:bg-[#050505] text-slate-700 dark:text-gray-300 flex flex-col font-sans overflow-hidden rounded-lg border border-slate-200 dark:border-gray-800/50 relative shadow-sm">

            {/* --- CONTROLS HEADER --- */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-gray-800 bg-white dark:bg-[#050505]">
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline" size="sm" onClick={handleToday}
                        className="h-8 px-2 text-xs font-medium dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                        <RotateCcw className="h-3 w-3 mr-1.5" />
                        Hoje
                    </Button>
                    <div className="flex items-center rounded-md border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900/50">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-gray-100" onClick={handlePrevDay}>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <div className="w-px h-4 bg-slate-200 dark:bg-gray-700" />
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-gray-100" onClick={handleNextDay}>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                    </div>

                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" className="h-8 gap-2 text-sm font-semibold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-800">
                                <CalendarIcon className="h-4 w-4 text-slate-500" />
                                {format(currentDate, "d 'de' MMMM, yyyy", { locale: ptBR })}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="single"
                                selected={currentDate}
                                onSelect={(date) => date && setCurrentDate(date)}
                                initialFocus
                            />
                        </PopoverContent>
                    </Popover>
                </div>

                {/* Right side info? */}
                <div className="text-xs text-slate-400 dark:text-gray-600 font-medium hidden sm:block">
                    Visualização Diária (24h)
                </div>
            </div>


            {/* Container Principal do Cronograma (Scrollável X e Y) */}
            <div className="flex-1 w-full flex flex-col relative overflow-hidden">
                <div className="flex-1 w-full overflow-auto custom-scrollbar bg-white dark:bg-[#050505]">
                    {/* Inner Container com largura mínima para garantir colunas largas */}
                    <div className="min-w-[1200px] h-full flex flex-col relative">

                        {/* --- HEADER (Horas) Sticky --- */}
                        <div className="sticky top-0 z-10 bg-slate-50 dark:bg-[#050505] flex border-b border-slate-200 dark:border-gray-800 h-[40px] shrink-0 shadow-sm">
                            {hours.map((h, i) => (
                                <div key={i} className="flex-1 min-w-[50px] flex items-center justify-center border-r border-slate-200 dark:border-gray-800/50 last:border-r-0">
                                    <span className="text-[10px] font-medium text-slate-400 dark:text-gray-500">
                                        {h.label}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* --- BODY (Grade e Tarefas) --- */}
                        <div className="relative flex-1 w-full">

                            {/* Fundo da Grade (Colunas das Horas) */}
                            <div className="absolute inset-0 flex min-h-full pointer-events-none">
                                {hours.map((h, i) => {
                                    return (
                                        <div key={i} className="flex-1 min-w-[50px] border-r border-slate-100 dark:border-gray-800/30 h-full relative">
                                        </div>
                                    )
                                })}
                            </div>

                            {/* LINHA DE TEMPO ATUAL (Hora Atual) */}
                            {isSameDay(currentDate, new Date()) && (() => {
                                const now = new Date()
                                const mins = now.getHours() * 60 + now.getMinutes()
                                const left = (mins / TOTAL_MINUTES) * 100

                                return (
                                    <div
                                        className="absolute top-0 bottom-0 w-[1.5px] bg-[#5465FF] z-0 shadow-[0_0_10px_rgba(84,101,255,0.6)] pointer-events-none transition-all duration-1000"
                                        style={{ left: `${left}%` }}
                                    >
                                        <div className="absolute -top-[5px] -left-[4.5px] w-[10px] h-[10px] bg-[#5465FF] rounded-full border-2 border-white dark:border-[#050505]"></div>
                                    </div>
                                )
                            })()}

                            {/* --- RENDER ROWS --- */}
                            <div className="relative w-full min-h-full pt-4 pb-12">
                                <div
                                    className="relative w-full"
                                    style={{ minHeight: `${Math.max(processedTasks.length * (LANE_HEIGHT + LANE_GAP), LANE_HEIGHT)}px` }}
                                >
                                    {processedTasks.flatMap((row, rowIndex) =>
                                        row.map(task => {
                                            const style = getTaskStyle(task, rowIndex)
                                            return (
                                                <div
                                                    key={task.id}
                                                    style={style}
                                                    className="absolute pointer-events-auto"
                                                    onClick={() => {
                                                        if (task._kind === 'event') {
                                                            onEventClick?.(task._event)
                                                            return
                                                        }
                                                        onTaskClick?.(task)
                                                    }}
                                                >
                                                    <GanttCard
                                                        task={task}
                                                        accentColor={getAccentColor(task)}
                                                    />
                                                </div>
                                            )
                                        })
                                    )}
                                </div>

                                {processedTasks.length === 0 && (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 dark:text-gray-600 text-sm mt-20 gap-2">
                                        <span className="opacity-50">Nenhuma tarefa agendada para hoje.</span>
                                    </div>
                                )}
                            </div>

                        </div>
                    </div>
                </div>
            </div>

            <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent; 
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1; 
          border-radius: 3px;
        }
        .dark .custom-scrollbar::-webkit-scrollbar-track {
            background: #050505;
        }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb {
            background: #333;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94a3b8; 
        }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #555;
        }
      `}</style>
        </div>
    );
};

// Componente do Card de Tarefa
const GanttCard = ({ task, accentColor }: { task: any, accentColor: string }) => {
    return (
        <div
            className={cn(
                "w-full h-full bg-white dark:bg-[#18181B] rounded-md border border-slate-200 dark:border-gray-800 shadow-sm dark:shadow-lg flex items-center px-3 group hover:border-slate-300 dark:hover:border-gray-700 transition-colors cursor-pointer z-10 overflow-hidden",
            )}
        >
            {/* Pill Colorida Vertical */}
            <div className={`w-1 h-5 ${accentColor} rounded-full mr-3 shrink-0`}></div>

            {/* Texto */}
            <div className="flex flex-col justify-center mr-auto overflow-hidden min-w-0">
                <div className="flex items-baseline gap-2">
                    <span className="text-slate-700 dark:text-gray-200 text-sm font-medium whitespace-nowrap truncate">{task.title}</span>
                    {task._kind === 'event' && (
                        <span className="text-[9px] font-semibold uppercase tracking-wide text-violet-600 bg-violet-50 border border-violet-100 rounded px-1.5 py-0.5">
                            Evento
                        </span>
                    )}
                </div>
                <span className="text-slate-500 dark:text-gray-500 text-[10px] font-normal whitespace-nowrap truncate">
                    {format(task._start, 'HH:mm')} - {format(task._end, 'HH:mm')}
                </span>
            </div>

            {/* Avatares */}
            {task._kind !== 'event' && (
                <div className="flex -space-x-2 shrink-0 ml-2">
                    {task.assignees?.slice(0, 3).map((user: any, idx: number) => (
                        <Avatar key={idx} className="w-6 h-6 border-white dark:border-[#18181B] grayscale opacity-70 group-hover:grayscale-0 group-hover:opacity-100 transition-all">
                            <AvatarImage src={user.avatar} />
                            <AvatarFallback className="text-[8px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">{user.name.substring(0, 2)}</AvatarFallback>
                        </Avatar>
                    ))}
                </div>
            )}
        </div>
    )
}

export default TeamSchedule;
