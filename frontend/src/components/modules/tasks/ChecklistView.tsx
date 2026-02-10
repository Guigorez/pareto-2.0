'use client'

import { useState, useRef, memo, useCallback, useDeferredValue } from 'react'
import { Task } from './types'
import { Check, Trash2, RotateCcw, ChevronDown, ChevronRight, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TaskQuickModal } from './TaskQuickModal'

interface ChecklistViewProps {
    tasks: Task[]
    onCreateTask: (title: string) => void
    onToggleTask: (task: Task) => void
    onDeleteTask?: (task: Task) => void
    onUpdateTask?: (taskId: string | number, updates: { title?: string; description?: string }) => void
    onPromoteToKanban?: (task: Task) => void
    onRestoreTask?: (task: Task) => void
    readOnly?: boolean
}

// Calculate days remaining before auto-delete
function getDaysRemaining(completedAt: string | undefined): number {
    if (!completedAt) return 7
    const completedDate = new Date(completedAt)
    const now = new Date()
    const diffMs = now.getTime() - completedDate.getTime()
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    return Math.max(0, 7 - diffDays)
}

// ============================================================================
// MEMOIZED TASK ITEM - Prevents re-render on every keystroke
// ============================================================================
interface TaskItemProps {
    task: Task
    isCompleting: boolean
    isFading: boolean
    onCheck: (task: Task) => void
    onClick: (task: Task) => void
    onDelete?: (task: Task) => void
    readOnly?: boolean
}

const TaskItem = memo(function TaskItem({
    task,
    isCompleting,
    isFading,
    onCheck,
    onClick,
    onDelete,
    readOnly = false
}: TaskItemProps) {
    return (
        <div
            className={cn(
                "group flex items-center gap-3 py-2.5 px-2 rounded-lg transition-all duration-300",
                isFading && "opacity-0 -translate-x-4",
                !isCompleting && !isFading && !readOnly && "hover:bg-slate-50 dark:hover:bg-slate-900/50"
            )}
        >
            {/* Round Checkbox */}
            <button
                onClick={() => { if (!readOnly) onCheck(task) }}
                disabled={isCompleting || readOnly}
                className={cn(
                    "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all duration-200 shrink-0",
                    isCompleting
                        ? "bg-green-500 border-green-500"
                        : "border-slate-300 dark:border-slate-600",
                    !readOnly && "hover:border-green-400 dark:hover:border-green-500"
                )}
            >
                <Check
                    className={cn(
                        "w-3 h-3 text-white transition-all duration-200",
                        isCompleting ? "opacity-100 scale-100" : "opacity-0 scale-0"
                    )}
                />
            </button>

            {/* Task Title - Click to open Quick Modal */}
            <span
                onClick={() => { if (!readOnly) onClick(task) }}
                className={cn(
                    "flex-1 transition-all duration-300",
                    readOnly ? "cursor-not-allowed" : "cursor-pointer",
                    isCompleting
                        ? "line-through text-slate-400 dark:text-slate-600"
                        : "text-slate-700 dark:text-slate-200",
                    !readOnly && "hover:text-primary"
                )}
            >
                {task.title}
            </span>

            {/* Hover Actions - Only Delete */}
            <div className={cn(
                "flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity",
                isCompleting && "hidden"
            )}>
                {onDelete && !readOnly && (
                    <button
                        onClick={() => onDelete(task)}
                        className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                        title="Excluir"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        </div>
    )
})

// ============================================================================
// MEMOIZED COMPLETED TASK ITEM
// ============================================================================
interface CompletedTaskItemProps {
    task: Task
    onRestore: (task: Task) => void
    readOnly?: boolean
}

const CompletedTaskItem = memo(function CompletedTaskItem({
    task,
    onRestore,
    readOnly = false
}: CompletedTaskItemProps) {
    const daysRemaining = getDaysRemaining(task.completedAt)

    return (
        <div className="group flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
            {/* Completed Checkbox (filled) */}
            <div className="w-5 h-5 rounded-full bg-green-500/20 border-2 border-green-500/40 flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 text-green-500/60" />
            </div>

            {/* Task Title (strikethrough) */}
            <span className="flex-1 line-through text-slate-400 dark:text-slate-600 text-sm">
                {task.title}
            </span>

            {/* Days Remaining Badge */}
            <span className="flex items-center gap-1 text-[10px] text-slate-300 dark:text-slate-700">
                <Clock className="w-3 h-3" />
                {daysRemaining}d
            </span>

            {/* Restore Button */}
            <button
                onClick={() => { if (!readOnly) onRestore(task) }}
                className={cn(
                    "p-1.5 text-slate-400 rounded transition-all",
                    readOnly ? "opacity-40 cursor-not-allowed" : "opacity-0 group-hover:opacity-100 hover:text-primary hover:bg-primary/10"
                )}
                title="Restaurar"
            >
                <RotateCcw className="w-3.5 h-3.5" />
            </button>
        </div>
    )
})

// ============================================================================
// MAIN CHECKLIST VIEW COMPONENT
// ============================================================================
export function ChecklistView({
    tasks,
    onCreateTask,
    onToggleTask,
    onDeleteTask,
    onUpdateTask,
    onPromoteToKanban,
    onRestoreTask,
    readOnly = false
}: ChecklistViewProps) {
    const [inputValue, setInputValue] = useState('')
    const [completingTasks, setCompletingTasks] = useState<Set<string>>(new Set())
    const [fadingTasks, setFadingTasks] = useState<Set<string>>(new Set())
    const [selectedTask, setSelectedTask] = useState<Task | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [showCompleted, setShowCompleted] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)

    // Defer input value to prevent blocking renders
    const deferredInputValue = useDeferredValue(inputValue)

    // Filter: active tasks (todo and in_progress)
    const activeTasks = tasks.filter(t => t.status === 'todo' || t.status === 'in_progress')

    // Filter: completed tasks (done) - only within 7 days
    const completedTasks = tasks.filter(t => {
        if (t.status !== 'done') return false
        const daysRemaining = getDaysRemaining(t.completedAt)
        return daysRemaining > 0
    })

    // Sort: urgent first
    const sortedActiveTasks = [...activeTasks].sort((a, b) => {
        if (a.priority === 'urgent' && b.priority !== 'urgent') return -1
        if (a.priority !== 'urgent' && b.priority === 'urgent') return 1
        return 0
    })

    // Memoized callbacks to prevent child re-renders
    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
        if (readOnly) return
        if (e.key === 'Enter' && inputValue.trim()) {
            onCreateTask(inputValue.trim())
            setInputValue('')
        }
    }, [inputValue, onCreateTask, readOnly])

    const handleCheck = useCallback((task: Task) => {
        const taskId = String(task.id)
        if (completingTasks.has(taskId)) return

        setCompletingTasks(prev => new Set(prev).add(taskId))

        setTimeout(() => {
            setFadingTasks(prev => new Set(prev).add(taskId))
        }, 1500)

        setTimeout(() => {
            onToggleTask(task)
            setCompletingTasks(prev => {
                const newSet = new Set(prev)
                newSet.delete(taskId)
                return newSet
            })
            setFadingTasks(prev => {
                const newSet = new Set(prev)
                newSet.delete(taskId)
                return newSet
            })
        }, 2000)
    }, [completingTasks, onToggleTask])

    const handleTaskClick = useCallback((task: Task) => {
        if (readOnly) return
        setSelectedTask(task)
        setModalOpen(true)
    }, [readOnly])

    const handleSaveTask = useCallback((taskId: string | number, updates: { title?: string; description?: string }) => {
        if (onUpdateTask) {
            onUpdateTask(taskId, updates)
        }
    }, [onUpdateTask])

    const handlePromoteToKanban = useCallback((task: Task) => {
        if (onPromoteToKanban) {
            onPromoteToKanban(task)
        }
    }, [onPromoteToKanban])

    const handleRestore = useCallback((task: Task) => {
        if (onRestoreTask) {
            onRestoreTask(task)
        } else {
            onToggleTask(task)
        }
    }, [onRestoreTask, onToggleTask])

    return (
        <>
            <div className="max-w-[800px] mx-auto px-6 py-8">

                {/* Flash Input */}
                <div className="mb-10 relative">
                    <input
                        ref={inputRef}
                        type="text"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="O que precisa ser feito?"
                        className={cn(
                            "w-full text-lg bg-transparent border-b border-slate-200 dark:border-slate-800 focus:border-primary outline-none py-3 px-1 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600 text-slate-800 dark:text-slate-100",
                            readOnly && "opacity-60 cursor-not-allowed"
                        )}
                        autoFocus={!readOnly}
                        disabled={readOnly}
                    />
                    <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[10px] text-slate-300 dark:text-slate-700 select-none">
                        Enter ↵
                    </span>
                </div>

                {/* Active Task List - Using Memoized Components */}
                <div className="space-y-1">
                    {sortedActiveTasks.length === 0 && (
                        <div className="text-center py-16">
                            <p className="text-slate-300 dark:text-slate-700 text-sm">Nenhuma tarefa pendente.</p>
                        </div>
                    )}

                    {sortedActiveTasks.map(task => (
                        <TaskItem
                            key={task.id}
                            task={task}
                            isCompleting={completingTasks.has(String(task.id))}
                            isFading={fadingTasks.has(String(task.id))}
                            onCheck={handleCheck}
                            onClick={handleTaskClick}
                            onDelete={onDeleteTask}
                            readOnly={readOnly}
                        />
                    ))}
                </div>

                {/* Completed Tasks Section - Collapsible */}
                {completedTasks.length > 0 && (
                    <div className="mt-8 border-t border-slate-100 dark:border-slate-800 pt-6">
                        <button
                            onClick={() => setShowCompleted(!showCompleted)}
                            className="flex items-center gap-2 text-sm text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors mb-4"
                        >
                            {showCompleted ? (
                                <ChevronDown className="w-4 h-4" />
                            ) : (
                                <ChevronRight className="w-4 h-4" />
                            )}
                            <span>Concluídos ({completedTasks.length})</span>
                        </button>

                        {showCompleted && (
                            <div className="space-y-1 pl-2">
                                {completedTasks.map(task => (
                                    <CompletedTaskItem
                                        key={task.id}
                                        task={task}
                                        onRestore={handleRestore}
                                        readOnly={readOnly}
                                    />
                                ))}

                                <p className="text-[10px] text-slate-300 dark:text-slate-700 pl-2 pt-2">
                                    Tarefas concluídas são removidas automaticamente após 7 dias.
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Quick Details Modal */}
            <TaskQuickModal
                task={selectedTask}
                open={modalOpen}
                onOpenChange={setModalOpen}
                onSave={handleSaveTask}
                onPromoteToKanban={handlePromoteToKanban}
            />
        </>
    )
}
