'use client'

import { Task, TaskStatus, CalendarEvent } from './types'
import { BoardColumnResponse } from '@/api/tasks'
import { TeamTimeline } from './TeamTimeline'

interface TaskDayViewProps {
    tasks: Task[]
    events?: CalendarEvent[]
    columns: BoardColumnResponse[]
    onTaskClick: (task: Task) => void
    onAddTask: (status: TaskStatus) => void
    onEditTask: (task: Task) => void
}

export function TaskDayView({
    tasks,
    events = [],
    columns = [],
    onTaskClick,
    onAddTask,
    onEditTask
}: TaskDayViewProps) {
    return (
        <div className="flex flex-col h-full bg-white dark:bg-slate-950">
            <TeamTimeline tasks={tasks} />
        </div>
    )
}
