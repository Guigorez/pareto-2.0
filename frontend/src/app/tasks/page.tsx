'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { MoreHorizontal, Calendar as CalendarIcon } from "lucide-react"
import { toast } from "sonner"
import { TimelineView } from "@/components/modules/tasks/TimelineView"
import { BoardView } from "@/components/modules/tasks/BoardView"
import { CalendarView } from "@/components/modules/tasks/CalendarView"
import { TaskDayView } from "@/components/modules/tasks/TaskDayView"
import { ChecklistView } from "@/components/modules/tasks/ChecklistView"
import { CalendarEventModal } from "@/components/modules/tasks/CalendarEventModal"
import { TaskModal } from "@/components/modules/tasks/TaskModal"
import { CreateTaskModal } from "@/components/modules/tasks/CreateTaskModal"
import { Task, TaskStatus, CalendarEvent, CalendarViewMode, CURRENT_USER } from "@/components/modules/tasks/types"
import { BoardColumnResponse } from "@/api/tasks"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import * as tasksApi from "@/api/tasks"
import { cn } from "@/lib/utils"

export default function TasksPage() {
    const searchParams = useSearchParams()
    const view = searchParams.get('tab') || 'tarefa'

    // Modal de Detalhamento (edição completa)
    const [selectedTask, setSelectedTask] = useState<Task | null>(null)
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)

    // Modal de Criação (formulário simples)
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [createModalStatus, setCreateModalStatus] = useState<TaskStatus>('todo')
    const [editingTask, setEditingTask] = useState<Task | null>(null)

    // Lista de tarefas
    const [tasks, setTasks] = useState<Task[]>([])
    const [isLoading, setIsLoading] = useState(true)

    // Calendar state
    const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([])
    const [calendarViewMode, setCalendarViewMode] = useState<CalendarViewMode>('week')
    const [isEventModalOpen, setIsEventModalOpen] = useState(false)
    const [eventModalDate, setEventModalDate] = useState<Date | undefined>()
    const [editingEvent, setEditingEvent] = useState<CalendarEvent | undefined>()

    // Column state
    const [columns, setColumns] = useState<BoardColumnResponse[]>([])

    // Load tasks and events from API on mount
    useEffect(() => {
        const loadData = async () => {
            try {
                const [apiTasks, apiEvents, apiColumns] = await Promise.all([
                    tasksApi.fetchTasks(),
                    tasksApi.fetchEvents(),
                    tasksApi.fetchColumns()
                ])

                // Convert API response to frontend Task format
                const convertedTasks: Task[] = apiTasks.map(t => ({
                    id: String(t.id),
                    title: t.title,
                    description: t.description,
                    status: t.status as TaskStatus,
                    priority: t.priority as any,
                    startDate: t.start_date || '',
                    dueDate: t.due_date || '',
                    completedAt: t.completed_at,
                    assignees: t.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar || '' })),
                    tags: t.tags,
                    project: t.project,
                    subtasks: t.subtasks.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
                }))

                // Convert API events to frontend CalendarEvent format
                const convertedEvents: CalendarEvent[] = apiEvents.map(e => ({
                    id: String(e.id),
                    title: e.title,
                    description: e.description,
                    startDate: e.start_date,
                    endDate: e.end_date,
                    type: e.event_type as any,
                    color: e.color
                }))

                setTasks(convertedTasks)
                setCalendarEvents(convertedEvents)
                setColumns(apiColumns)
            } catch (error) {
                console.error('Failed to load tasks:', error)
            } finally {
                setIsLoading(false)
            }
        }
        loadData()
    }, [])

    // Clique em tarefa existente -> abre modal de detalhamento
    const handleTaskClick = (task: Task) => {
        setSelectedTask(task)
        setIsDetailModalOpen(true)
    }

    // Adicionar nova tarefa -> abre modal de criação simplificado
    const handleAddTask = (status: TaskStatus) => {
        setEditingTask(null) // Limpa edição anterior
        setCreateModalStatus(status)
        setIsCreateModalOpen(true)
    }

    // Editar tarefa existente -> abre modal de criação com dados preenchidos
    const handleEditTask = (task: Task) => {
        setEditingTask(task)
        setCreateModalStatus(task.status)
        setIsCreateModalOpen(true)
    }

    // Callback quando uma tarefa é criada ou editada
    const handleTaskCreate = async (newTask: Task) => {
        try {
            if (editingTask) {
                // Atualizando tarefa existente
                const updated = await tasksApi.updateTask(Number(editingTask.id), {
                    title: newTask.title,
                    description: newTask.description,
                    status: newTask.status,
                    priority: newTask.priority,
                    start_date: newTask.startDate ? newTask.startDate.split('T')[0] : undefined,
                    due_date: newTask.dueDate ? newTask.dueDate.split('T')[0] : undefined,
                    project: newTask.project,
                    tags: newTask.tags,
                    assignees: newTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                    subtasks: newTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
                })
                setTasks(prev => prev.map(t => t.id === editingTask.id ? newTask : t))
            } else {
                // Criando nova tarefa
                const created = await tasksApi.createTask({
                    title: newTask.title,
                    description: newTask.description,
                    status: newTask.status,
                    priority: newTask.priority,
                    start_date: newTask.startDate ? newTask.startDate.split('T')[0] : undefined,
                    due_date: newTask.dueDate ? newTask.dueDate.split('T')[0] : undefined,
                    project: newTask.project,
                    tags: newTask.tags,
                    assignees: newTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                    subtasks: newTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
                })
                // Update with the actual ID from the server
                const taskWithServerId = { ...newTask, id: String(created.id) }
                setTasks(prev => [...prev, taskWithServerId])
            }
        } catch (error) {
            console.error('Failed to save task:', error)
        }
        setEditingTask(null)
        setIsCreateModalOpen(false)
    }

    // Callback quando uma tarefa é atualizada via modal de detalhes
    const handleTaskUpdate = async (updatedTask: Task) => {
        try {
            await tasksApi.updateTask(Number(updatedTask.id), {
                title: updatedTask.title,
                description: updatedTask.description,
                status: updatedTask.status,
                priority: updatedTask.priority,
                start_date: updatedTask.startDate || undefined,
                due_date: updatedTask.dueDate || undefined,
                project: updatedTask.project,
                tags: updatedTask.tags,
                assignees: updatedTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                subtasks: updatedTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
            })
            setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t))
        } catch (error) {
            console.error('Failed to update task:', error)
        }
    }

    // Callback quando uma tarefa é movida (Drag & Drop no Board)
    const handleTaskMove = async (task: Task, newStatus: TaskStatus) => {
        try {
            // Atualização otimista local (já feita pelo BoardView, mas garantindo consistência)
            const updatedTask = { ...task, status: newStatus }
            setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t))

            // Persistência no Backend
            await tasksApi.updateTask(Number(task.id), { status: newStatus })
            toast.success("Status atualizado!")
        } catch (error) {
            console.error('Failed to move task:', error)
            toast.error("Erro ao mover tarefa.")
            // Rollback em caso de erro
            setTasks(prev => prev.map(t => t.id === task.id ? task : t))
        }
    }

    // Calendar event handlers
    const handleCreateEvent = (date: Date) => {
        setEventModalDate(date)
        setEditingEvent(undefined)
        setIsEventModalOpen(true)
    }

    const handleEditEvent = (event: CalendarEvent) => {
        setEditingEvent(event)
        setEventModalDate(undefined)
        setIsEventModalOpen(true)
    }

    const handleSaveEvent = async (event: CalendarEvent) => {
        try {
            if (editingEvent) {
                await tasksApi.updateEvent(Number(editingEvent.id), {
                    title: event.title,
                    description: event.description,
                    start_date: event.startDate,
                    end_date: event.endDate,
                    event_type: event.type,
                    color: event.color
                })
                setCalendarEvents(prev => prev.map(e => e.id === editingEvent.id ? event : e))
            } else {
                const created = await tasksApi.createEvent({
                    title: event.title,
                    description: event.description,
                    start_date: event.startDate,
                    end_date: event.endDate,
                    event_type: event.type,
                    color: event.color
                })
                const eventWithServerId = { ...event, id: String(created.id) }
                setCalendarEvents(prev => [...prev, eventWithServerId])
            }
        } catch (error) {
            console.error('Failed to save event:', error)
        }
        setEditingEvent(undefined)
        setIsEventModalOpen(false)
    }

    const handleDeleteEvent = async (eventId: string) => {
        try {
            await tasksApi.deleteEvent(Number(eventId))
            setCalendarEvents(prev => prev.filter(e => e.id !== eventId))
            setIsEventModalOpen(false)
            toast.success("Evento excluído com sucesso!")
        } catch (error) {
            console.error('Failed to delete event:', error)
            toast.error("Erro ao excluir evento. Tente novamente.")
        }
    }

    // Callback quando uma tarefa é excluída
    const handleTaskDelete = async (taskId: string) => {
        try {
            await tasksApi.deleteTask(Number(taskId))
            setTasks(prev => prev.filter(t => t.id !== taskId))
            setIsDetailModalOpen(false)
            toast.success("Tarefa excluída com sucesso!")
        } catch (error) {
            console.error('Failed to delete task:', error)
            toast.error("Erro ao excluir tarefa. Tente novamente.")
        }
    }

    // --- Checklist Handlers ---
    const handleCreateChecklistTask = async (title: string) => {
        try {
            const newTask = await tasksApi.createTask({
                title,
                status: 'todo',
                priority: 'medium', // Default priority
                project: 'Inbox' // Default project/bucket
            })

            // Optimistic update (or use returned object)
            const taskWithServerId: Task = {
                id: String(newTask.id),
                title: newTask.title,
                description: newTask.description,
                status: newTask.status as any,
                priority: newTask.priority as any,
                startDate: '',
                dueDate: '',
                assignees: [],
                tags: [],
                project: newTask.project,
                subtasks: []
            }

            setTasks(prev => [...prev, taskWithServerId])
            toast.success("Tarefa criada!")
        } catch (error) {
            console.error('Failed to create checklist task:', error)
            toast.error("Erro ao criar tarefa.")
        }
    }

    const handleToggleChecklistTask = async (task: Task) => {
        // Toggle status: if done -> todo, if anything else -> done
        const newStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done'
        await handleTaskMove(task, newStatus)
    }

    const handleUpdateChecklistTask = async (taskId: string | number, updates: { title?: string; description?: string }) => {
        try {
            await tasksApi.updateTask(Number(taskId), updates)
            // Update local state
            setTasks(prev => prev.map(t =>
                String(t.id) === String(taskId)
                    ? { ...t, ...updates }
                    : t
            ))
            toast.success("Tarefa atualizada!")
        } catch (error) {
            console.error('Failed to update task:', error)
            toast.error("Erro ao atualizar tarefa.")
        }
    }

    const handlePromoteToKanban = (task: Task) => {
        // Open the full Task Modal for advanced editing
        setSelectedTask(task)
        setIsDetailModalOpen(true)
        toast.info("Edite os detalhes completos da tarefa para promovê-la ao Kanban.")
    }

    const handleRestoreTask = async (task: Task) => {
        // Restore completed task to todo status
        try {
            await tasksApi.updateTask(Number(task.id), { status: 'todo' })
            // Update local state: change status to todo and clear completedAt
            setTasks(prev => prev.map(t =>
                t.id === task.id
                    ? { ...t, status: 'todo' as TaskStatus, completedAt: undefined }
                    : t
            ))
            toast.success("Tarefa restaurada!")
        } catch (error) {
            console.error('Failed to restore task:', error)
            toast.error("Erro ao restaurar tarefa.")
        }
    }

    // --- Column Handlers ---

    const handleColumnMove = async (activeId: string, overId: string) => {
        const oldIndex = columns.findIndex(c => c.id === activeId)
        const newIndex = columns.findIndex(c => c.id === overId)

        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return

        // Otimista
        const newColumns = [...columns]
        const [moved] = newColumns.splice(oldIndex, 1)
        newColumns.splice(newIndex, 0, moved)

        // Atualizar ordem localmente para refletir UI instantaneamente
        const reorderedColumns = newColumns.map((col, index) => ({ ...col, order: index }))
        setColumns(reorderedColumns)

        // Persistir cada mudança de ordem (poderia ser otimizado com um endpoint de bulk update)
        try {
            await Promise.all(reorderedColumns.map(col =>
                tasksApi.updateColumn(col.id, { order: col.order })
            ))
        } catch (error) {
            console.error('Failed to reorder columns:', error)
            toast.error("Erro ao reordenar colunas.")
            // Reverter em caso de erro (TBD: implementar fetchColumns de novo)
        }
    }

    const handleAddColumn = async (title: string) => {
        try {
            const newOrder = columns.length
            const id = title.toLowerCase().replace(/\s+/g, '_') // Simple ID generation
            // Ensure unique ID
            const uniqueId = columns.some(c => c.id === id) ? `${id}_${Date.now()}` : id

            const newColumn = await tasksApi.createColumn({
                id: uniqueId,
                title,
                order: newOrder,
                color: 'slate'
            })
            setColumns(prev => [...prev, newColumn])
            toast.success("Quadro criado!")
        } catch (error) {
            console.error('Failed to create column:', error)
            toast.error("Erro ao criar quadro.")
        }
    }

    const handleEditColumn = async (columnId: string, title: string) => {
        try {
            const updated = await tasksApi.updateColumn(columnId, { title })
            setColumns(prev => prev.map(c => c.id === columnId ? updated : c))
            toast.success("Quadro atualizado!")
        } catch (error) {
            console.error('Failed to update column:', error)
            toast.error("Erro ao atualizar quadro.")
        }
    }

    const handleDeleteColumn = async (columnId: string) => {
        try {
            await tasksApi.deleteColumn(columnId)
            setColumns(prev => prev.filter(c => c.id !== columnId))
            // Mover tarefas para todo (localmente, backend já deve ter cuidado ou frontend atualiza)
            // Na verdade, backend não move tarefas automaticamente com a deleção da coluna a não ser que tenhamos implementado logic lá.
            // O ideal seria re-fetch tasks também.
            const tasks = await tasksApi.fetchTasks();

            // Convert API response to frontend Task format again (duplicate logic, should refactor)
            const convertedTasks: Task[] = tasks.map(t => ({
                id: String(t.id),
                title: t.title,
                description: t.description,
                status: t.status as TaskStatus,
                priority: t.priority as any,
                startDate: t.start_date || '',
                dueDate: t.due_date || '',
                assignees: t.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar || '' })),
                tags: t.tags,
                project: t.project,
                subtasks: t.subtasks.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
            }))
            setTasks(convertedTasks)

            toast.success("Quadro removido!")
        } catch (error) {
            console.error('Failed to delete column:', error)
            toast.error("Erro ao remover quadro.")
        }
    }

    return (
        <div className="flex flex-col pt-2 pb-0 max-w-[1600px] mx-auto w-full gap-4 bg-white dark:bg-slate-950 h-full px-1">

            {/* Modal de Detalhamento (edição completa) */}
            <TaskModal
                task={selectedTask}
                isOpen={isDetailModalOpen}
                onClose={() => setIsDetailModalOpen(false)}
                onUpdate={handleTaskUpdate}
                onDelete={handleTaskDelete}
            />

            {/* Modal de Criação (formulário simples) */}
            <CreateTaskModal
                isOpen={isCreateModalOpen}
                onClose={() => {
                    setEditingTask(null)
                    setIsCreateModalOpen(false)
                }}
                onCreate={handleTaskCreate}
                initialStatus={createModalStatus}
                editingTask={editingTask}
            />

            {/* Modal de Evento do Calendário */}
            <CalendarEventModal
                isOpen={isEventModalOpen}
                onClose={() => {
                    setEditingEvent(undefined)
                    setIsEventModalOpen(false)
                }}
                onSave={handleSaveEvent}
                initialDate={eventModalDate}
                event={editingEvent}
                onDelete={handleDeleteEvent}
            />

            {/* Section 1: Task Calendar (Only for Spreadsheet View) */}
            {(view === 'spreadsheet' || view === 'list') && (
                <section className="mb-0 border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-white dark:bg-slate-900 shadow-sm relative overflow-hidden mx-1">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <CalendarIcon className="h-4 w-4 text-primary" />
                            <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Cronograma de Tarefas</h2>
                        </div>
                        <button className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded border border-slate-100 dark:border-slate-800 transition-colors">
                            <MoreHorizontal className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="h-[200px]">
                        <TimelineView onTaskClick={handleTaskClick} />
                    </div>
                </section>
            )}

            {/* SECTION: Main View Area */}
            <section className="flex-1 min-h-0 overflow-hidden flex flex-col">
                <div className="flex-1 h-full">
                    {view === 'tarefa' && (
                        <TaskDayView
                            tasks={tasks}
                            events={calendarEvents}
                            columns={columns}
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            onEditTask={handleEditTask}
                        />
                    )}
                    {(view === 'kanban' || view === 'board') && (
                        <BoardView
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            onTaskMove={handleTaskMove}
                            externalTasks={tasks}
                            onEditTask={handleEditTask}
                            columns={columns}
                            onColumnMove={handleColumnMove}
                            onAddColumn={handleAddColumn}
                            onEditColumn={handleEditColumn}
                            onDeleteColumn={handleDeleteColumn}
                        />
                    )}
                    {view === 'timeline' && (
                        <CalendarView
                            tasks={tasks}
                            events={calendarEvents}
                            onTaskClick={handleTaskClick}
                            onEventClick={handleEditEvent}
                            onCreateEvent={handleCreateEvent}
                            viewMode={calendarViewMode}
                            onViewModeChange={setCalendarViewMode}
                        />
                    )}
                    {view === 'checklist' && (
                        <ChecklistView
                            tasks={tasks}
                            onCreateTask={handleCreateChecklistTask}
                            onToggleTask={handleToggleChecklistTask}
                            onUpdateTask={handleUpdateChecklistTask}
                            onPromoteToKanban={handlePromoteToKanban}
                            onDeleteTask={(task) => handleTaskDelete(String(task.id))}
                            onRestoreTask={handleRestoreTask}
                        />
                    )}
                </div>
            </section>
        </div>
    )
}
