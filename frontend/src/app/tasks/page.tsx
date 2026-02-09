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
import { CalendarEventModal } from "@/components/modules/tasks/CalendarEventModal"
import { TaskModal } from "@/components/modules/tasks/TaskModal"
import { CreateTaskModal } from "@/components/modules/tasks/CreateTaskModal"
import { Task, TaskStatus, CalendarEvent, CalendarViewMode, CURRENT_USER } from "@/components/modules/tasks/types"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import * as tasksApi from "@/api/tasks"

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

    // Load tasks and events from API on mount
    useEffect(() => {
        const loadData = async () => {
            try {
                const [apiTasks, apiEvents] = await Promise.all([
                    tasksApi.fetchTasks(),
                    tasksApi.fetchEvents()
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
                    start_date: newTask.startDate || undefined,
                    due_date: newTask.dueDate || undefined,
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
                    start_date: newTask.startDate || undefined,
                    due_date: newTask.dueDate || undefined,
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

    return (
        <div className="flex flex-col py-2 max-w-[1600px] mx-auto w-full gap-4 bg-white dark:bg-slate-950 h-full px-1">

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
            <section className="flex-1">
                <div className="pb-10">
                    {view === 'tarefa' && (
                        <TaskDayView
                            tasks={tasks}
                            events={calendarEvents}
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            onEditTask={handleEditTask}
                        />
                    )}
                    {(view === 'kanban' || view === 'board') && (
                        <BoardView
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            externalTasks={tasks}
                            onEditTask={handleEditTask}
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
                </div>
            </section>
        </div>
    )
}
