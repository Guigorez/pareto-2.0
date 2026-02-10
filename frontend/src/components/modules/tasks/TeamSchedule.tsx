'use client'

import { useMemo } from 'react'
import { Task, User, CURRENT_USER } from './types'
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { addDays, startOfWeek, format, isSameDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface TeamScheduleProps {
    tasks: Task[]
    currentDate: Date
    onDateSelect: (date: Date) => void
    onTaskClick: (task: Task) => void
}

export function TeamSchedule({ tasks, currentDate, onDateSelect, onTaskClick }: TeamScheduleProps) {
    // Generate week days (Sunday to Saturday) based on currentDate
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 }) // Sunday start
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

    // Extract unique users from tasks + current user
    const users = useMemo(() => {
        const uniqueUsers = new Map<string, User>()

        // Always include current user at the top
        uniqueUsers.set(CURRENT_USER.id, CURRENT_USER)

        tasks.forEach(task => {
            task.assignees.forEach(user => {
                if (!uniqueUsers.has(user.id)) {
                    uniqueUsers.set(user.id, user)
                }
            })
        })

        return Array.from(uniqueUsers.values())
    }, [tasks])

    // Helper to get tasks for a user on a specific day
    const getTasksForUserAndDay = (userId: string, date: Date) => {
        const dateStr = format(date, 'yyyy-MM-dd')
        return tasks.filter(task => {
            // Check if task is due on this day
            const taskDue = task.dueDate ? task.dueDate.split('T')[0] : ''
            // Check if user is assigned
            const isAssigned = task.assignees.some(u => u.id === userId)

            return taskDue === dateStr && isAssigned
        })
    }

    return (
        <div className="flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
            {/* Header: Days of the Week */}
            <div className="flex border-b border-slate-100 dark:border-slate-800">
                {/* Empty corner for User column */}
                <div className="w-[200px] shrink-0 p-3 border-r border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Membros</span>
                </div>

                {/* Days Columns */}
                <div className="flex-1 grid grid-cols-7">
                    {weekDays.map((day, i) => {
                        const isToday = isSameDay(day, new Date())
                        const isSelected = isSameDay(day, currentDate)

                        return (
                            <button
                                key={i}
                                onClick={() => onDateSelect(day)}
                                className={cn(
                                    "flex flex-col items-center justify-center p-2 border-r border-slate-100 dark:border-slate-800 last:border-r-0 transition-colors relative",
                                    isSelected ? "bg-blue-50/50 dark:bg-blue-900/10" : "hover:bg-slate-50 dark:hover:bg-slate-800",
                                    isToday && !isSelected && "bg-slate-50/50"
                                )}
                            >
                                {isToday && (
                                    <div className="absolute top-1 right-1 w-1.5 h-1.5 bg-blue-500 rounded-full" />
                                )}
                                <span className={cn("text-[10px] font-medium uppercase mb-0.5", isSelected ? "text-blue-600" : "text-slate-500")}>
                                    {format(day, 'EEE', { locale: ptBR }).replace('.', '')}
                                </span>
                                <span className={cn("text-lg font-bold leading-none", isSelected ? "text-blue-700" : "text-slate-700 dark:text-slate-200")}>
                                    {format(day, 'd')}
                                </span>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Grid: Users vs Days */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar">
                {users.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-slate-400 opacity-60">
                        <span className="text-sm">Nenhum membro encontrado.</span>
                    </div>
                ) : (
                    users.map(user => (
                        <div key={user.id} className="flex border-b border-slate-100 dark:border-slate-800 min-h-[80px]">
                            {/* User Row Header */}
                            <div className="w-[200px] shrink-0 p-3 border-r border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 flex items-center gap-3">
                                <Avatar className="h-8 w-8 border border-white shadow-sm">
                                    <AvatarImage src={user?.avatar} />
                                    <AvatarFallback>{user?.name?.[0] || '?'}</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-col min-w-0">
                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{user?.name || 'Sem Nome'}</span>
                                    <span className="text-[10px] text-slate-400 truncate">Core Team</span>
                                </div>
                            </div>

                            {/* Tasks Cells */}
                            <div className="flex-1 grid grid-cols-7 relative">
                                {/* Vertical grid lines helper */}
                                <div className="absolute inset-0 grid grid-cols-7 pointer-events-none">
                                    {Array.from({ length: 7 }).map((_, i) => (
                                        <div key={i} className="border-r border-slate-100 dark:border-slate-800 h-full last:border-r-0" />
                                    ))}
                                </div>

                                {weekDays.map((day, i) => {
                                    const dayTasks = getTasksForUserAndDay(user.id, day)
                                    const isSelected = isSameDay(day, currentDate)

                                    return (
                                        <div key={i} className={cn(
                                            "p-1.5 flex flex-col gap-1.5 relative z-10",
                                            isSelected && "bg-blue-50/30 dark:bg-blue-900/5"
                                        )}>
                                            {dayTasks.map(task => (
                                                <div
                                                    key={task.id}
                                                    onClick={() => onTaskClick(task)}
                                                    className={cn(
                                                        "group relative px-2 py-1.5 rounded-md border text-[10px] font-medium cursor-pointer shadow-sm transition-all hover:scale-[1.02] hover:shadow-md",
                                                        task.status === 'done' ? "bg-green-50 border-green-200 text-green-700" :
                                                            task.status === 'in_progress' ? "bg-blue-50 border-blue-200 text-blue-700" :
                                                                task.status === 'review' ? "bg-orange-50 border-orange-200 text-orange-700" :
                                                                    "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                                    )}
                                                >
                                                    <div className="line-clamp-2 leading-tight">{task.title}</div>
                                                </div>
                                            ))}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    )
}
