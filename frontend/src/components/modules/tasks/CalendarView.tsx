'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { Task, CalendarEvent, CalendarViewMode } from './types'
import { ChevronLeft, ChevronRight, Plus, Calendar, Clock, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface CalendarViewProps {
    tasks: Task[]
    events: CalendarEvent[]
    onTaskClick?: (task: Task) => void
    onEventClick?: (event: CalendarEvent) => void
    onCreateEvent?: (date: Date) => void
    viewMode: CalendarViewMode
    onViewModeChange: (mode: CalendarViewMode) => void
    readOnly?: boolean
}

// Helper functions
const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate()
const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay()

const formatDate = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

const formatShortDate = (date: Date) => {
    return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

const isSameDay = (d1: Date, d2: Date) => {
    return d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate()
}

// Safe date parsing helper
const safeParseDate = (dateStr: string | undefined): Date | null => {
    if (!dateStr) return null
    try {
        const hasTimezone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(dateStr)
        const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
        const normalized = isDateOnly
            ? `${dateStr}T00:00:00`
            : hasTimezone
                ? dateStr.replace(/([zZ]|[+-]\d{2}:?\d{2})$/, '')
                : dateStr
        const date = new Date(normalized)
        return isNaN(date.getTime()) ? null : date
    } catch {
        return null
    }
}

// Compare dates ignoring time
const isSameDateString = (dateStr1: string | undefined, dateStr2: string): boolean => {
    if (!dateStr1) return false
    // Extract just the date part (YYYY-MM-DD) from both strings
    const date1 = dateStr1.split('T')[0]
    const date2 = dateStr2.split('T')[0]
    return date1 === date2
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const HOURS = Array.from({ length: 24 }, (_, i) => i)

export function CalendarView({
    tasks,
    events,
    onTaskClick,
    onEventClick,
    onCreateEvent,
    viewMode,
    onViewModeChange,
    readOnly = false
}: CalendarViewProps) {
    const [currentDate, setCurrentDate] = useState(new Date())

    const today = new Date()

    // Navigation
    const navigatePrev = () => {
        const newDate = new Date(currentDate)
        if (viewMode === 'day') newDate.setDate(newDate.getDate() - 1)
        else if (viewMode === 'week') newDate.setDate(newDate.getDate() - 7)
        else newDate.setMonth(newDate.getMonth() - 1)
        setCurrentDate(newDate)
    }

    const navigateNext = () => {
        const newDate = new Date(currentDate)
        if (viewMode === 'day') newDate.setDate(newDate.getDate() + 1)
        else if (viewMode === 'week') newDate.setDate(newDate.getDate() + 7)
        else newDate.setMonth(newDate.getMonth() + 1)
        setCurrentDate(newDate)
    }

    const goToToday = () => setCurrentDate(new Date())

    // Get items for a specific day
    const getItemsForDay = (date: Date) => {
        const dateStr = date.toISOString().split('T')[0]

        // Use the new safe comparison function
        const dayTasks = tasks.filter(task => isSameDateString(task.dueDate, dateStr))
        const dayEvents = events.filter(event => isSameDateString(event.startDate, dateStr))

        return { tasks: dayTasks, events: dayEvents }
    }

    // Get week days
    const getWeekDays = () => {
        const startOfWeek = new Date(currentDate)
        startOfWeek.setDate(currentDate.getDate() - currentDate.getDay())
        return Array.from({ length: 7 }, (_, i) => {
            const day = new Date(startOfWeek)
            day.setDate(startOfWeek.getDate() + i)
            return day
        })
    }

    // Month grid
    const getMonthGrid = () => {
        const year = currentDate.getFullYear()
        const month = currentDate.getMonth()
        const daysInMonth = getDaysInMonth(year, month)
        const firstDay = getFirstDayOfMonth(year, month)

        const grid: (Date | null)[] = []

        // Empty cells for days before the first day of the month
        for (let i = 0; i < firstDay; i++) {
            grid.push(null)
        }

        // Days of the month
        for (let day = 1; day <= daysInMonth; day++) {
            grid.push(new Date(year, month, day))
        }

        return grid
    }

    // Header with navigation
    const CalendarHeader = () => (
        <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" onClick={navigatePrev} className="h-8 w-8">
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={navigateNext} className="h-8 w-8">
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
                <Button variant="outline" size="sm" onClick={goToToday} className="text-xs">
                    Hoje
                </Button>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white capitalize">
                    {viewMode === 'day' && formatDate(currentDate)}
                    {viewMode === 'week' && `Semana de ${formatShortDate(getWeekDays()[0])}`}
                    {viewMode === 'month' && currentDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                </h2>
            </div>

            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
                {(['day', 'week', 'month'] as CalendarViewMode[]).map((mode) => (
                    <button
                        key={mode}
                        onClick={() => onViewModeChange(mode)}
                        className={cn(
                            "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
                            viewMode === mode
                                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        )}
                    >
                        {mode === 'day' && 'Dia'}
                        {mode === 'week' && 'Semana'}
                        {mode === 'month' && 'Mês'}
                    </button>
                ))}
            </div>
        </div>
    )

    // Day View
    const DayView = () => {
        const items = getItemsForDay(currentDate)
        const isToday = isSameDay(currentDate, today)
        // Initialize with null to avoid hydration mismatch, update only on client
        const [now, setNow] = useState<Date | null>(null)
        const [isClient, setIsClient] = useState(false)
        const [rowStride, setRowStride] = useState(64)
        const rowRefs = useRef<Array<HTMLDivElement | null>>([])

        useEffect(() => {
            setIsClient(true)
            setNow(new Date())
            const interval = setInterval(() => setNow(new Date()), 60000) // Update every minute
            return () => clearInterval(interval)
        }, [])

        useEffect(() => {
            const update = () => {
                const row0 = rowRefs.current[0]
                const row1 = rowRefs.current[1]
                if (row0 && row1) {
                    const top0 = row0.getBoundingClientRect().top
                    const top1 = row1.getBoundingClientRect().top
                    const stride = top1 - top0
                    if (stride && !Number.isNaN(stride)) {
                        setRowStride(stride)
                        return
                    }
                }
                if (row0) {
                    const height = row0.getBoundingClientRect().height
                    if (height && !Number.isNaN(height)) {
                        setRowStride(height)
                    }
                }
            }
            update()
            const row0 = rowRefs.current[0]
            const observer = row0 ? new ResizeObserver(update) : null
            if (row0 && observer) observer.observe(row0)
            return () => observer?.disconnect()
        }, [])

        return (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="grid grid-cols-[60px_1fr] divide-x divide-slate-200 dark:divide-slate-700">
                    {/* Time column */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {HOURS.map(hour => (
                            <div key={hour} className="h-16 flex items-start justify-end pr-2 pt-1">
                                <span className="text-[10px] text-slate-400">{hour.toString().padStart(2, '0')}:00</span>
                            </div>
                        ))}
                    </div>

                    {/* Events column */}
                    <div className="relative divide-y divide-slate-100 dark:divide-slate-800">
                        {/* Current time indicator - only render on client */}
                        {isClient && isToday && now && (
                            <div
                                className="absolute left-0 right-0 border-t-2 border-red-500 z-40 pointer-events-none"
                                style={{
                                    top: `${((now.getHours() + now.getMinutes() / 60) * rowStride)}px`
                                }}
                            >
                                <div className="absolute -left-1 -top-1.5 w-3 h-3 bg-red-500 rounded-full" />
                            </div>
                        )}

                        {HOURS.map(hour => (
                            <div
                                key={hour}
                                ref={(el) => {
                                    if (hour === 0) rowRefs.current[0] = el
                                    if (hour === 1) rowRefs.current[1] = el
                                }}
                                className={cn(
                                    "h-16 transition-colors",
                                    readOnly ? "cursor-default" : "hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                                )}
                                onClick={() => {
                                    if (readOnly) return
                                    const eventDate = new Date(currentDate)
                                    eventDate.setHours(hour, 0, 0, 0)
                                    onCreateEvent?.(eventDate)
                                }}
                            />
                        ))}

                        {/* Render events */}
                        {items.events.map(event => {
                            const startDate = safeParseDate(event.startDate)
                            const endDate = safeParseDate(event.endDate)

                            // Skip if dates are invalid
                            if (!startDate || !endDate) return null

                            const startHour = startDate.getHours()
                            const startMinutes = startDate.getMinutes()
                            const endHour = endDate.getHours()
                            const endMinutes = endDate.getMinutes()

                            // Calculate exact position based on minutes
                            const startPosition = (startHour + startMinutes / 60) * rowStride
                            const endPosition = (endHour + endMinutes / 60) * rowStride
                            const durationHeight = Math.max(endPosition - startPosition, 32) // Min height 30 mins

                            return (
                                <div
                                    key={event.id}
                                    onClick={() => { if (!readOnly) onEventClick?.(event) }}
                                    className="absolute left-1 right-1 bg-blue-500 text-white text-xs px-2 py-1 rounded cursor-pointer hover:bg-blue-600 transition-colors z-20"
                                    style={{
                                        top: `${startPosition + 2}px`,
                                        height: `${durationHeight - 4}px` // Subtract padding
                                    }}
                                >
                                    <div className="font-medium truncate">{event.title}</div>
                                    <div className="text-blue-100 text-[10px]">
                                        {startDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                        {' - '}
                                        {endDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </div>
                                </div>
                            )
                        })}

                        {/* Render tasks as all-day items at top */}
                        {items.tasks.length > 0 && (
                            <div className="absolute top-0 left-1 right-1 flex flex-wrap gap-1 p-1 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 z-30">
                                {items.tasks.map(task => (
                                    <div
                                        key={task.id}
                                        onClick={() => { if (!readOnly) onTaskClick?.(task) }}
                                        className={cn(
                                            "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs px-2 py-1 rounded transition-colors",
                                            readOnly ? "cursor-default" : "cursor-pointer hover:bg-amber-200"
                                        )}
                                    >
                                        {task.title}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Empty state */}
                        {items.tasks.length === 0 && items.events.length === 0 && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="text-center text-slate-400">
                                    <Calendar className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">Nenhum evento para este dia</p>
                                    <p className="text-xs">Clique em um horário para criar</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )
    }

    // Week View
    const WeekView = () => {
        const weekDays = getWeekDays()

        return (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                {/* Header with day names */}
                <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-slate-200 dark:border-slate-700">
                    <div className="p-2" />
                    {weekDays.map((day, i) => (
                        <div
                            key={i}
                            className={cn(
                                "p-2 text-center border-l border-slate-200 dark:border-slate-700",
                                isSameDay(day, today) && "bg-blue-50 dark:bg-blue-900/20"
                            )}
                        >
                            <div className="text-xs text-slate-500">{WEEKDAYS[i]}</div>
                            <div className={cn(
                                "text-sm font-semibold",
                                isSameDay(day, today) ? "text-blue-600" : "text-slate-900 dark:text-white"
                            )}>
                                {day.getDate()}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Time grid */}
                <div className="grid grid-cols-[60px_repeat(7,1fr)]">
                    {HOURS.slice(6, 22).map(hour => (
                        <div key={hour} className="contents">
                            <div className="h-12 flex items-start justify-end pr-2 pt-1 border-b border-slate-100 dark:border-slate-800">
                                <span className="text-[10px] text-slate-400">{hour.toString().padStart(2, '0')}:00</span>
                            </div>
                                {weekDays.map((day, dayIndex) => {
                                const items = getItemsForDay(day)
                                const hourEvents = items.events.filter(e => {
                                    const eventStart = safeParseDate(e.startDate)
                                    return eventStart && eventStart.getHours() === hour
                                })

                                return (
                                    <div
                                        key={dayIndex}
                                        className={cn(
                                            "h-12 border-l border-b border-slate-100 dark:border-slate-800 transition-colors relative",
                                            !readOnly && "hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer",
                                            readOnly && "cursor-default",
                                            isSameDay(day, today) && "bg-blue-50/50 dark:bg-blue-900/10"
                                        )}
                                        onClick={() => {
                                            if (readOnly) return
                                            const eventDate = new Date(day)
                                            eventDate.setHours(hour, 0, 0, 0)
                                            onCreateEvent?.(eventDate)
                                        }}
                                    >
                                        {hourEvents.map(event => (
                                            <div
                                                key={event.id}
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    if (!readOnly) onEventClick?.(event)
                                                }}
                                                className="absolute inset-x-0.5 top-0.5 bottom-0.5 bg-blue-500 text-white text-[10px] px-1 rounded cursor-pointer hover:bg-blue-600 z-10 overflow-hidden"
                                            >
                                                <span className="font-medium truncate block">{event.title}</span>
                                            </div>
                                        ))}
                                    </div>
                                )
                            })}
                        </div>
                    ))}
                </div>

                {/* Tasks row at bottom */}
                <div className="border-t border-slate-200 dark:border-slate-700 p-2">
                    <div className="text-xs font-medium text-slate-500 mb-2">Tarefas da Semana</div>
                    <div className="grid grid-cols-7 gap-1">
                        {weekDays.map((day, i) => {
                            const items = getItemsForDay(day)
                            return (
                                <div key={i} className="space-y-1">
                                    {items.tasks.slice(0, 3).map(task => (
                                        <div
                                            key={task.id}
                                            onClick={() => onTaskClick?.(task)}
                                            className={cn(
                                                "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] px-1.5 py-0.5 rounded truncate",
                                                readOnly ? "cursor-default" : "cursor-pointer hover:bg-amber-200"
                                            )}
                                        >
                                            {task.title}
                                        </div>
                                    ))}
                                    {items.tasks.length > 3 && (
                                        <div className="text-[10px] text-slate-400">+{items.tasks.length - 3} mais</div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>
        )
    }

    // Month View
    const MonthView = () => {
        const grid = getMonthGrid()

        return (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                {/* Weekday headers */}
                <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-700">
                    {WEEKDAYS.map(day => (
                        <div key={day} className="p-2 text-center text-xs font-medium text-slate-500 bg-slate-50 dark:bg-slate-800">
                            {day}
                        </div>
                    ))}
                </div>

                {/* Calendar grid */}
                <div className="grid grid-cols-7">
                    {grid.map((date, i) => {
                        if (!date) {
                            return <div key={i} className="min-h-[100px] bg-slate-50 dark:bg-slate-800/50 border-b border-r border-slate-100 dark:border-slate-700" />
                        }

                        const items = getItemsForDay(date)
                        const isCurrentMonth = date.getMonth() === currentDate.getMonth()
                        const isToday_ = isSameDay(date, today)

                        return (
                            <div
                                key={i}
                                className={cn(
                                    "min-h-[100px] p-1 border-b border-r border-slate-100 dark:border-slate-700 transition-colors",
                                    !readOnly && "hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer",
                                    readOnly && "cursor-default",
                                    !isCurrentMonth && "opacity-50"
                                )}
                                onClick={() => { if (!readOnly) onCreateEvent?.(date) }}
                            >
                                <div className={cn(
                                    "w-6 h-6 flex items-center justify-center text-xs font-medium rounded-full mb-1",
                                    isToday_ ? "bg-blue-600 text-white" : "text-slate-700 dark:text-slate-300"
                                )}>
                                    {date.getDate()}
                                </div>

                                <div className="space-y-0.5">
                                    {/* Show tasks first (max 2) */}
                                    {items.tasks.slice(0, 2).map(task => (
                                        <div
                                            key={task.id}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                if (!readOnly) onTaskClick?.(task)
                                            }}
                                            className={cn(
                                                "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] px-1.5 py-0.5 rounded truncate",
                                                readOnly ? "cursor-default" : "cursor-pointer hover:bg-amber-200"
                                            )}
                                        >
                                            {task.title}
                                        </div>
                                    ))}

                                    {/* Show events (max 2) */}
                                    {items.events.slice(0, 2).map(event => (
                                        <div
                                            key={event.id}
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                if (!readOnly) onEventClick?.(event)
                                            }}
                                            className={cn(
                                                "bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-[10px] px-1.5 py-0.5 rounded truncate flex items-center gap-1",
                                                readOnly ? "cursor-default" : "cursor-pointer hover:bg-blue-200"
                                            )}
                                        >
                                            <Clock className="h-2.5 w-2.5" />
                                            {event.title}
                                        </div>
                                    ))}

                                    {/* Overflow indicator */}
                                    {(items.tasks.length + items.events.length) > 4 && (
                                        <div className="text-[10px] text-slate-400 pl-1">
                                            +{items.tasks.length + items.events.length - 4} mais
                                        </div>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>
        )
    }

    return (
        <div className="p-4">
            <CalendarHeader />

            {viewMode === 'day' && <DayView />}
            {viewMode === 'week' && <WeekView />}
            {viewMode === 'month' && <MonthView />}
        </div>
    )
}
