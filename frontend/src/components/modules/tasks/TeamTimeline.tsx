'use client'

import { useMemo, useState } from 'react'
import { Task } from './types'
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { addDays, subDays, format, isSameDay, differenceInDays, isWeekend } from 'date-fns'
import { ChevronDown } from 'lucide-react'

interface TeamTimelineProps {
    tasks: Task[]
    currentDate?: Date
}

// Configuration
const DAY_WIDTH = 56
const DAYS_COUNT = 22

export function TeamTimeline({ tasks, currentDate = new Date() }: TeamTimelineProps) {
    const [viewDate, setViewDate] = useState(currentDate)

    // Generate visible dates (22 days window)
    const dates = useMemo(() => {
        const start = subDays(viewDate, 7)
        return Array.from({ length: DAYS_COUNT }, (_, i) => addDays(start, i))
    }, [viewDate])

    // Find today index
    const todayIndex = useMemo(() => {
        const today = new Date()
        return dates.findIndex(date => isSameDay(date, today))
    }, [dates])

    // Get day abbreviation
    const getDayAbbreviation = (date: Date) => {
        const day = date.getDay()
        const abbreviations = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
        return abbreviations[day]
    }

    // Calculate task position and width
    const getTaskStyle = (task: Task, gridStart: Date) => {
        const taskStart = task.startDate ? new Date(task.startDate) : new Date(task.dueDate)
        const taskEnd = task.dueDate ? new Date(task.dueDate) : new Date(task.startDate)

        if (isNaN(taskStart.getTime())) return null
        const finalEnd = isNaN(taskEnd.getTime()) ? taskStart : taskEnd

        const daysFromStart = differenceInDays(taskStart, gridStart)
        const duration = differenceInDays(finalEnd, taskStart) + 1

        if (daysFromStart + duration < 0 || daysFromStart > dates.length) return null

        return {
            left: `${daysFromStart * DAY_WIDTH + 8}px`,
            width: `${Math.max(1, duration) * DAY_WIDTH - 16}px`
        }
    }

    // Get task color
    const getTaskColor = (status: string) => {
        switch (status) {
            case 'done': return 'bg-emerald-500'
            case 'in_progress': return 'bg-blue-500'
            case 'review': return 'bg-purple-500'
            default: return 'bg-orange-500'
        }
    }

    return (
        <div className="flex flex-col h-full bg-[#f9fafb] overflow-hidden rounded-xl">
            {/* Header */}
            <header className="flex-none px-4 py-3 flex justify-end items-center">
                <div className="flex space-x-2">
                    <button className="flex items-center space-x-2 bg-gray-100 hover:bg-gray-200 text-sm font-medium px-3 py-1.5 rounded-lg transition-colors text-gray-700">
                        <span>Today</span>
                        <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <circle cx="12" cy="12" r="10" strokeWidth="2"/>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2"/>
                        </svg>
                    </button>
                    <button className="flex items-center space-x-2 bg-gray-100 hover:bg-gray-200 text-sm font-medium px-3 py-1.5 rounded-lg transition-colors text-gray-700">
                        <span>{format(viewDate, 'MMMM d')}</span>
                        <ChevronDown className="w-4 h-4 text-gray-500" />
                    </button>
                </div>
            </header>

            {/* Timeline */}
            <div className="flex-1 overflow-auto relative">
                <div className="min-w-max h-full">
                    {/* Days Header */}
                    <div className="flex border-b border-gray-200">
                        {dates.map((date, i) => {
                            const isToday = i === todayIndex
                            const weekend = isWeekend(date)
                            const dayAbbr = getDayAbbreviation(date)
                            const dayNumber = format(date, 'dd')
                            
                            return (
                                <div
                                    key={i}
                                    className={cn(
                                        "flex items-center justify-center border-r border-gray-200 shrink-0 text-xs font-medium text-gray-500",
                                        weekend && "diagonal-stripe-light"
                                    )}
                                    style={{ width: DAY_WIDTH, height: 40 }}
                                >
                                    {isToday ? (
                                        <div className="flex flex-col items-center">
                                            <span>{dayNumber} {dayAbbr}</span>
                                            <div className="w-2 h-2 bg-blue-500 rounded-full mt-0.5" />
                                        </div>
                                    ) : (
                                        <span>{dayNumber} {dayAbbr}</span>
                                    )}
                                </div>
                            )
                        })}
                    </div>

                    {/* Grid and Tasks */}
                    <div className="relative" style={{ minHeight: '400px' }}>
                        {/* Grid columns */}
                        <div className="absolute inset-0 flex pointer-events-none">
                            {dates.map((date, i) => {
                                const weekend = isWeekend(date)
                                return (
                                    <div
                                        key={i}
                                        className={cn(
                                            "border-r border-gray-200 shrink-0 h-full",
                                            weekend && "diagonal-stripe-light"
                                        )}
                                        style={{ width: DAY_WIDTH }}
                                    />
                                )
                            })}
                        </div>

                        {/* Current time line */}
                        {todayIndex >= 0 && (
                            <div 
                                className="absolute top-0 bottom-0 w-0.5 bg-blue-500 z-10 pointer-events-none"
                                style={{ 
                                    left: `${todayIndex * DAY_WIDTH + DAY_WIDTH / 2}px`
                                }}
                            >
                                <div className="absolute -top-1 -left-1 w-2 h-2 bg-blue-500 rounded-full" />
                            </div>
                        )}

                        {/* Task cards - positioned absolutely */}
                        <div className="relative pt-6 px-2">
                            {tasks.map((task, index) => {
                                const style = getTaskStyle(task, dates[0])
                                if (!style) return null

                                // Calculate vertical position to avoid overlap
                                const topPosition = 8 + (index % 5) * 56
                                const color = getTaskColor(task.status)
                                const taskStart = task.startDate ? new Date(task.startDate) : new Date(task.dueDate)
                                const taskEnd = task.dueDate ? new Date(task.dueDate) : new Date(task.startDate)
                                const startStr = format(taskStart, 'MMM d')
                                const endStr = format(taskEnd, 'MMM d')
                                
                                return (
                                    <div
                                        key={task.id}
                                        className="absolute h-11 bg-white rounded-lg shadow-sm border border-gray-200 flex items-center px-3 cursor-pointer hover:shadow-md transition-shadow group"
                                        style={{
                                            left: style.left,
                                            width: style.width,
                                            top: `${topPosition}px`,
                                            zIndex: 20
                                        }}
                                    >
                                        {/* Color indicator */}
                                        <div className={cn("w-1 h-6 rounded-full mr-3 shrink-0", color)} />
                                        
                                        {/* Task info */}
                                        <div className="flex-grow min-w-0 flex items-center gap-3">
                                            <span className="text-sm font-medium text-gray-800 truncate">
                                                {task.title}
                                            </span>
                                            <span className="text-xs text-gray-400 shrink-0">
                                                {startStr} - {endStr}
                                            </span>
                                        </div>

                                        {/* Avatars */}
                                        <div className="flex -space-x-2 ml-3 shrink-0">
                                            {task.assignees.slice(0, 3).map((user, i) => (
                                                <Avatar key={i} className="w-6 h-6 border-2 border-white">
                                                    <AvatarImage src={user.avatar} />
                                                    <AvatarFallback className="text-[10px] bg-gray-100">
                                                        {user.name?.charAt(0)}
                                                    </AvatarFallback>
                                                </Avatar>
                                            ))}
                                            {task.assignees.length > 3 && (
                                                <div className="w-6 h-6 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center text-[10px] font-medium text-gray-600">
                                                    +{task.assignees.length - 3}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
