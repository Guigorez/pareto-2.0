'use client'

import { useState, useMemo } from 'react'
import { Task, TaskStatus, CalendarEvent, CURRENT_USER } from './types'
import { BoardView } from './BoardView'
import { ChevronLeft, ChevronRight, Clock, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from '@/lib/utils'

interface TaskDayViewProps {
    tasks: Task[]
    events?: CalendarEvent[]
    onTaskClick: (task: Task) => void
    onAddTask: (status: TaskStatus) => void
    onEditTask: (task: Task) => void
}

// Helper functions
const formatWeekday = (date: Date) => {
    const weekday = date.toLocaleDateString('pt-BR', { weekday: 'short' })
    return weekday.toUpperCase().replace('.', '')
}

const isSameDay = (d1: Date, d2: Date) => {
    return d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate()
}

const formatISODate = (date: Date) => {
    return date.toISOString().split('T')[0]
}

export function TaskDayView({
    tasks,
    events = [],
    onTaskClick,
    onAddTask,
    onEditTask
}: TaskDayViewProps) {
    const today = new Date()
    const [selectedDate, setSelectedDate] = useState(today)
    const [weekOffset, setWeekOffset] = useState(0)

    // Generate week days: 3 before + today + 3 after (8 days for better visibility)
    const weekDays = useMemo(() => {
        const baseDate = new Date(today)
        baseDate.setDate(baseDate.getDate() + (weekOffset * 7))

        return Array.from({ length: 8 }, (_, i) => {
            const day = new Date(baseDate)
            day.setDate(baseDate.getDate() - 3 + i)
            return day
        })
    }, [weekOffset])

    // Filter tasks for selected date
    const filteredTasks = useMemo(() => {
        const selectedDateStr = formatISODate(selectedDate)
        return tasks.filter(task => task.dueDate === selectedDateStr)
    }, [tasks, selectedDate])

    // Get tasks for a specific date
    const getTasksForDate = (date: Date) => {
        const dateStr = formatISODate(date)
        return tasks.filter(task => task.dueDate === dateStr)
    }

    // Get events for a specific date
    const getEventsForDate = (date: Date) => {
        const dateStr = formatISODate(date)
        return events.filter(event => event.startDate.startsWith(dateStr))
    }

    // Navigation handlers
    const navigatePrev = () => setWeekOffset(prev => prev - 1)
    const navigateNext = () => setWeekOffset(prev => prev + 1)

    return (
        <div className="flex flex-col h-full">
            {/* Timeline Calendar - Elegant Design */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl mx-1 mb-4 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                            Semana de Trabalho
                        </h3>
                    </div>
                    <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={navigatePrev} className="h-7 w-7 hover:bg-slate-100 dark:hover:bg-slate-800">
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={navigateNext} className="h-7 w-7 hover:bg-slate-100 dark:hover:bg-slate-800">
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-slate-100 dark:hover:bg-slate-800">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </div>
                </div>

                {/* Days Header Row */}
                <div className="grid grid-cols-8 border-b border-slate-100 dark:border-slate-800">
                    {weekDays.map((day, index) => {
                        const isToday = isSameDay(day, today)
                        const isSelected = isSameDay(day, selectedDate)

                        return (
                            <button
                                key={index}
                                onClick={() => setSelectedDate(day)}
                                className={cn(
                                    "py-3 text-center transition-all border-r border-slate-100 dark:border-slate-800 last:border-r-0",
                                    isSelected
                                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                                        : isToday
                                            ? "bg-blue-50 dark:bg-blue-900/20"
                                            : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                )}
                            >
                                <div className={cn(
                                    "text-[10px] font-medium mb-0.5",
                                    isSelected ? "text-white/70 dark:text-slate-500" : "text-slate-400"
                                )}>
                                    {formatWeekday(day)}
                                </div>
                                <div className={cn(
                                    "text-sm font-bold",
                                    isSelected ? "" : isToday ? "text-blue-600 dark:text-blue-400" : "text-slate-700 dark:text-slate-200"
                                )}>
                                    {day.getDate()}
                                </div>
                                <div className={cn(
                                    "text-[10px]",
                                    isSelected ? "text-white/70 dark:text-slate-500" : "text-slate-400"
                                )}>
                                    {day.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                                </div>
                            </button>
                        )
                    })}
                </div>

                {/* Tasks/Events Area */}
                <div className="grid grid-cols-8 min-h-[60px]">
                    {weekDays.map((day, index) => {
                        const dayTasks = getTasksForDate(day)
                        const dayEvents = getEventsForDate(day)
                        const isToday = isSameDay(day, today)
                        const isWeekend = day.getDay() === 0 || day.getDay() === 6

                        return (
                            <div
                                key={index}
                                className={cn(
                                    "p-1.5 border-r border-slate-100 dark:border-slate-800 last:border-r-0 min-h-[60px] relative",
                                    isWeekend && "bg-slate-50/50 dark:bg-slate-800/30 bg-[repeating-linear-gradient(135deg,transparent,transparent_4px,rgba(0,0,0,0.02)_4px,rgba(0,0,0,0.02)_8px)]"
                                )}
                            >
                                {/* Today indicator */}
                                {isToday && (
                                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1 h-1 bg-slate-900 dark:bg-white rounded-full" />
                                )}

                                {/* Events */}
                                {dayEvents.map((event, eventIdx) => (
                                    <div
                                        key={`event-${eventIdx}`}
                                        className={cn(
                                            "text-[10px] px-2 py-1 rounded mb-1 truncate cursor-pointer hover:opacity-80",
                                            event.type === 'meeting' && "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
                                            event.type === 'reminder' && "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
                                            event.type === 'other' && "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                                        )}
                                    >
                                        {event.title}
                                    </div>
                                ))}

                                {/* Tasks */}
                                {dayTasks.slice(0, 3).map((task, taskIdx) => (
                                    <div
                                        key={`task-${taskIdx}`}
                                        onClick={() => onTaskClick(task)}
                                        className={cn(
                                            "text-[10px] px-2 py-1 rounded mb-1 truncate cursor-pointer hover:opacity-80",
                                            task.status === 'in_progress' && "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
                                            task.status === 'todo' && "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
                                            task.status === 'review' && "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
                                            task.status === 'done' && "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                                        )}
                                    >
                                        {task.title}
                                    </div>
                                ))}

                                {/* More indicator */}
                                {dayTasks.length > 3 && (
                                    <div className="text-[9px] text-slate-400 text-center">
                                        +{dayTasks.length - 3} mais
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Page Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-2 px-2">
                <div className="flex items-center gap-4">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                        Tarefas - {selectedDate.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}
                    </h1>
                    <div className="flex items-center gap-2 text-xs text-gray-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full">
                        <Clock className="h-3 w-3" />
                        <span>{filteredTasks.length} tarefa(s)</span>
                    </div>
                </div>

                <div className="flex items-center gap-4 mt-4 md:mt-0">
                    <div className="flex -space-x-2">
                        <Avatar className="h-7 w-7 border-2 border-white dark:border-slate-900 shadow-sm">
                            <AvatarImage src={CURRENT_USER.avatar} />
                            <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                        </Avatar>
                    </div>
                </div>
            </div>

            {/* Filtered Kanban */}
            <div className="flex-1 overflow-x-auto">
                <BoardView
                    onTaskClick={onTaskClick}
                    onAddTask={onAddTask}
                    externalTasks={filteredTasks}
                    onEditTask={onEditTask}
                    readOnly={true}
                    compact={true}
                />
            </div>
        </div>
    )
}
