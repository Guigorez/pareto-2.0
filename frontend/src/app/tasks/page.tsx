'use client'

import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { MoreHorizontal, Calendar as CalendarIcon } from "lucide-react"
import { toast } from "sonner"
import { TimelineView } from "@/components/modules/tasks/TimelineView"
import { BoardView } from "@/components/modules/tasks/BoardView"
import { CalendarView } from "@/components/modules/tasks/CalendarView"
import { TaskDayView } from "@/components/modules/tasks/TaskDayView"
import { ChecklistView } from "@/components/modules/tasks/ChecklistView"
import TeamSchedule from "@/components/modules/tasks/TeamSchedule"
import { CalendarEventModal } from "@/components/modules/tasks/CalendarEventModal"
import { TaskModal } from "@/components/modules/tasks/TaskModal"
import { CreateTaskModal } from "@/components/modules/tasks/CreateTaskModal"
import { Task, TaskStatus, CalendarEvent, CalendarViewMode, TaskScope } from "@/components/modules/tasks/types"
import { useRoles } from "@/hooks/use-roles"
import { useUserContext } from "@/context/UserContext"
import { BoardColumnResponse } from "@/api/tasks"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import * as tasksApi from "@/api/tasks"
import { cn } from "@/lib/utils"

function TasksPageContent() {
    const searchParams = useSearchParams()
    const { currentUser } = useUserContext() as any
    const { data: roles } = useRoles()
    const view = searchParams.get('tab') || 'schedule'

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

    const scope = (searchParams.get('scope') || 'general') as TaskScope

    const getScopeParams = (selectedScope: TaskScope) => {
        if (selectedScope === 'personal') {
            return { scope: 'personal', owner_id: currentUser.id, team_id: undefined }
        }
        if (selectedScope === 'team') {
            return { scope: 'team', owner_id: undefined, team_id: searchParams.get('team_id') || undefined }
        }
        return { scope: 'general', owner_id: undefined, team_id: undefined }
    }

    const getUserHeaders = () => {
        const teamId = searchParams.get('team_id')
        return {
            'X-User-Id': currentUser.id,
            'X-Team-Id': teamId || (currentUser.teams?.[0] || 'team_default'),
            'X-User-Role': currentUser.role || 'user',
            'X-User-Teams': (currentUser.teams || []).join(',')
        }
    }

    // Load tasks and events from API on mount
    useEffect(() => {
        const loadData = async () => {
            try {
                const [apiTasks, apiEvents, apiColumns] = await Promise.all([
                    tasksApi.fetchTasks(undefined, getUserHeaders()),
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
                    visibilityScope: (t.visibility_scope as TaskScope) || 'general',
                    ownerId: t.owner_id,
                    teamId: t.team_id,
                    editLockUserId: t.edit_lock_user_id,
                    editLockAt: t.edit_lock_at,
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
    }, [scope])

    // Clique em tarefa existente -> abre modal de detalhamento
    const handleTaskClick = async (task: Task) => {
        if (!isEditableTask(task)) {
            toast.error("Sem permissao para editar esta tarefa.")
            return
        }
        try {
            const locked = await tasksApi.lockTask(Number(task.id), getUserHeaders())
            setTasks(prev => prev.map(t => t.id === task.id ? {
                ...t,
                editLockUserId: locked.edit_lock_user_id,
                editLockAt: locked.edit_lock_at
            } : t))

            setSelectedTask({
                ...task,
                editLockUserId: locked.edit_lock_user_id,
                editLockAt: locked.edit_lock_at
            })
            setIsDetailModalOpen(true)
        } catch (error) {
            console.error('Failed to lock task:', error)
            toast.error("Tarefa em edicao por outro usuario.")
            return
        }
    }

    // Adicionar nova tarefa -> abre modal de criação simplificado
    const handleAddTask = (status: TaskStatus) => {
        setEditingTask(null) // Limpa edição anterior
        setCreateModalStatus(status)
        setIsCreateModalOpen(true)
    }

    // Editar tarefa existente -> abre modal de criação com dados preenchidos
    const handleEditTask = async (task: Task) => {
        if (!isEditableTask(task)) {
            toast.error("Sem permissao para editar esta tarefa.")
            return
        }
        try {
            const locked = await tasksApi.lockTask(Number(task.id), getUserHeaders())
            setTasks(prev => prev.map(t => t.id === task.id ? {
                ...t,
                editLockUserId: locked.edit_lock_user_id,
                editLockAt: locked.edit_lock_at
            } : t))

            setEditingTask({
                ...task,
                editLockUserId: locked.edit_lock_user_id,
                editLockAt: locked.edit_lock_at
            })
            setCreateModalStatus(task.status)
            setIsCreateModalOpen(true)
        } catch (error) {
            console.error('Failed to lock task:', error)
            toast.error("Tarefa em edicao por outro usuario.")
            return
        }
    }

    // Callback quando uma tarefa é criada ou editada
    const handleTaskCreate = async (newTask: Task) => {
        try {
            const scopeParams = getScopeParams(scope)
            const assignedScope: TaskScope = (newTask.visibilityScope || scopeParams.scope) as TaskScope
            if (assignedScope === 'personal' && (newTask.ownerId || scopeParams.owner_id) !== currentUser.id) {
                toast.error("Sem permissao para criar tarefa individual para outro usuario.")
                return
            }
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
                    visibility_scope: newTask.visibilityScope || scopeParams.scope,
                    owner_id: newTask.ownerId || scopeParams.owner_id,
                    team_id: newTask.teamId || scopeParams.team_id,
                    tags: newTask.tags,
                    assignees: newTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                    subtasks: newTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
                }, getUserHeaders())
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
                    visibility_scope: newTask.visibilityScope || scopeParams.scope,
                    owner_id: newTask.ownerId || scopeParams.owner_id,
                    team_id: newTask.teamId || scopeParams.team_id,
                    tags: newTask.tags,
                    assignees: newTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                    subtasks: newTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
                }, getUserHeaders())
                // Update with the actual ID from the server
                const taskWithServerId = { ...newTask, id: String(created.id) }
                setTasks(prev => [...prev, taskWithServerId])
            }
        } catch (error) {
            console.error('Failed to save task:', error)
            toast.error("Nao foi possivel salvar a tarefa.")
        }
        setEditingTask(null)
        setIsCreateModalOpen(false)
    }

    // Callback quando uma tarefa é atualizada via modal de detalhes
    const handleTaskUpdate = async (updatedTask: Task) => {
        if (!isEditableTask(updatedTask)) {
            toast.error("Sem permissao para editar esta tarefa.")
            return
        }
        try {
            await tasksApi.updateTask(Number(updatedTask.id), {
                title: updatedTask.title,
                description: updatedTask.description,
                status: updatedTask.status,
                priority: updatedTask.priority,
                start_date: updatedTask.startDate || undefined,
                due_date: updatedTask.dueDate || undefined,
                project: updatedTask.project,
                visibility_scope: updatedTask.visibilityScope,
                owner_id: updatedTask.ownerId,
                team_id: updatedTask.teamId,
                tags: updatedTask.tags,
                assignees: updatedTask.assignees.map(a => ({ id: a.id, name: a.name, avatar: a.avatar })),
                subtasks: updatedTask.subtasks?.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
            }, getUserHeaders())
            setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...updatedTask, editLockUserId: t.editLockUserId, editLockAt: t.editLockAt } : t))
        } catch (error) {
            console.error('Failed to update task:', error)
            toast.error("Nao foi possivel atualizar a tarefa.")
        }
    }

    // Callback quando uma tarefa é movida (Drag & Drop no Board)
    const handleTaskMove = async (task: Task, newStatus: TaskStatus) => {
        if (!isEditableTask(task)) {
            toast.error("Sem permissao para editar esta tarefa.")
            return
        }
        try {
            // Atualização otimista local (já feita pelo BoardView, mas garantindo consistência)
            const updatedTask = { ...task, status: newStatus }
            setTasks(prev => prev.map(t => t.id === task.id ? updatedTask : t))

            // Persistência no Backend
            await tasksApi.updateTask(Number(task.id), { status: newStatus }, getUserHeaders())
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
            await tasksApi.deleteTask(Number(taskId), getUserHeaders())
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
            const scopeParams = getScopeParams(scope)
            const newTask = await tasksApi.createTask({
                title,
                status: 'todo',
                priority: 'medium', // Default priority
                project: 'Inbox', // Default project/bucket
                visibility_scope: scopeParams.scope,
                owner_id: scopeParams.owner_id,
                team_id: scopeParams.team_id,
            }, getUserHeaders())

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
                visibilityScope: (newTask.visibility_scope as TaskScope) || scopeParams.scope,
                ownerId: newTask.owner_id || scopeParams.owner_id,
                teamId: newTask.team_id || scopeParams.team_id,
                editLockUserId: newTask.edit_lock_user_id,
                editLockAt: newTask.edit_lock_at,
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
            await tasksApi.updateTask(Number(taskId), updates, getUserHeaders())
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
            await tasksApi.updateTask(Number(task.id), { status: 'todo' }, getUserHeaders())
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
            const tasks = await tasksApi.fetchTasks(undefined, getUserHeaders());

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
                visibilityScope: (t.visibility_scope as TaskScope) || 'general',
                ownerId: t.owner_id,
                teamId: t.team_id,
                editLockUserId: t.edit_lock_user_id,
                editLockAt: t.edit_lock_at,
                subtasks: t.subtasks.map(s => ({ id: s.id, title: s.title, completed: s.completed }))
            }))
            setTasks(convertedTasks)

            toast.success("Quadro removido!")
        } catch (error) {
            console.error('Failed to delete column:', error)
            toast.error("Erro ao remover quadro.")
        }
    }

    const isEditableTask = (task: Task) => {
        // 1. Personal Scope: SACRED - Only owner can edit
        if (task.visibilityScope === 'personal') {
            return task.ownerId === currentUser.id
        }

        // 2. Supervisor: Global Read-Only
        if (currentUser.role === 'supervisor') {
            return false
        }

        // 3. Admin: Global Editor (except Personal)
        if (currentUser.role === 'admin') {
            return true
        }

        // 4. Cross-Team Assignee: If you are assigned, you can edit
        if (task.assignees?.some(a => a.id === currentUser.id)) {
            return true
        }

        // 5. Edit Lock Check (Applies to everyone)
        if (task.editLockUserId && task.editLockUserId !== currentUser.id) {
            return false
        }

        // 6. General Scope: Gerente can edit
        if (task.visibilityScope === 'general') {
            return currentUser.role === 'gerente'
        }

        // 7. Team Scope: Team Member (User/Gerente) can edit
        if (task.visibilityScope === 'team' || task.teamId) {
            const teamToCheck = task.teamId || 'team_default'
            return currentUser.teams?.includes(teamToCheck) || false
        }

        return false
    }

    const filterTasksByScope = (allTasks: Task[]) => {
        if (scope === 'personal') {
            return allTasks.filter(t => t.ownerId === currentUser.id)
        }
        if (scope === 'team') {
            const teamId = searchParams.get('team_id')
            if (teamId) {
                return allTasks.filter(t => t.teamId === teamId)
            }
            return allTasks
        }
        return allTasks.filter(t => t.visibilityScope !== 'personal' || t.ownerId === currentUser.id)
    }

    const scopedTasks = filterTasksByScope(tasks)
    const visibleTasks = scopedTasks.filter(t => t.visibilityScope !== 'personal' || t.ownerId === currentUser.id)
    const teamColumns = useMemo(() => {
        const cols: { id: string; title: string; order: number }[] = [
            { id: 'general', title: 'Geral', order: 0 }
        ]

        if (roles) {
            roles.forEach((role, index) => {
                cols.push({
                    id: String(role.id),
                    title: role.name,
                    order: index + 1
                })
            })
        }

        return cols
    }, [roles])

    const todayStr = new Date().toISOString().split('T')[0]
    const todayTasks = visibleTasks
        .filter(task => task.dueDate && task.dueDate.startsWith(todayStr))
        .map(task => ({
            ...task,
            // Temporarily override status for BoardView grouping in "All Task" section
            status: (task.teamId || 'general') as any
        }))


    // Determine ReadOnly State for Current View
    const isReadOnlyView = () => {
        if (currentUser.role === 'supervisor') return true
        if (currentUser.role === 'admin') return false // Admin is never read-only (except personal, handled in isEditableTask)

        // Personal Scope
        if (scope === 'personal') return false // Owner always edits own tasks

        // General Scope
        if (scope === 'general') {
            // Only Gerente can edit General scope
            return currentUser.role !== 'gerente'
        }

        // Team Scope
        if (scope === 'team') {
            const currentTeamId = searchParams.get('team_id')
            // User/Gerente can only edit if they belong to the selected team
            return !currentTeamId || !currentUser.teams?.includes(currentTeamId)
        }

        return true // Default safe
    }

    const readOnlyMode = isReadOnlyView()

    return (
        <div className="flex flex-col pt-2 pb-0 max-w-[1600px] mx-auto w-full gap-4 bg-white dark:bg-slate-950 h-full px-1">
            {readOnlyMode && (
                <div className="mx-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-semibold px-3 py-2 flex items-center justify-between">
                    <span>Modo de visualização: você não tem permissão para editar neste contexto.</span>
                    {currentUser.role === 'supervisor' && <span className="text-[10px] uppercase border border-amber-300 px-1 rounded">Supervisor</span>}
                </div>
            )}

            {/* Modal de Detalhamento (edição completa) */}
            <TaskModal
                task={selectedTask}
                isOpen={isDetailModalOpen}
                onClose={() => {
                    if (selectedTask) {
                        tasksApi.unlockTask(Number(selectedTask.id), getUserHeaders()).catch(() => null)
                    }
                    setSelectedTask(null)
                    setIsDetailModalOpen(false)
                }}
                onUpdate={handleTaskUpdate}
                onDelete={handleTaskDelete}
                readOnly={!selectedTask || !isEditableTask(selectedTask)}
            />

            {/* Modal de Criação (formulário simples) */}
            <CreateTaskModal
                isOpen={isCreateModalOpen}
                onClose={() => {
                    if (editingTask) {
                        tasksApi.unlockTask(Number(editingTask.id), getUserHeaders()).catch(() => null)
                    }
                    setEditingTask(null)
                    setIsCreateModalOpen(false)
                }}
                onCreate={handleTaskCreate}
                initialStatus={createModalStatus}
                editingTask={editingTask}
                defaultScope={scope}
                defaultOwnerId={currentUser.id}
                defaultTeamId={searchParams.get('team_id') || "team_default"}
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
                readOnly={readOnlyMode}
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
                    {(view === 'kanban' || view === 'board') && (
                        <BoardView
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            onTaskMove={handleTaskMove}
                            externalTasks={visibleTasks}
                            onEditTask={handleEditTask}
                            columns={columns}
                            onColumnMove={handleColumnMove}
                            onAddColumn={handleAddColumn}
                            onEditColumn={handleEditColumn}
                            onDeleteColumn={handleDeleteColumn}
                            readOnly={readOnlyMode}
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
                            readOnly={readOnlyMode}
                        />
                    )}
                    {view === 'checklist' && (
                        <ChecklistView
                            tasks={scopedTasks}
                            onCreateTask={handleCreateChecklistTask}
                            onToggleTask={handleToggleChecklistTask}
                            onUpdateTask={handleUpdateChecklistTask}
                            onPromoteToKanban={handlePromoteToKanban}
                            onDeleteTask={(task) => handleTaskDelete(String(task.id))}
                            onRestoreTask={handleRestoreTask}
                            readOnly={readOnlyMode}
                        />
                    )}
                    {view === 'schedule' && (
                        <div className="flex flex-col gap-4 h-full">
                            <section className="flex-[0_0_40%] min-h-0 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                                <TeamSchedule
                                    tasks={[]}
                                    events={calendarEvents}
                                    onTaskClick={handleTaskClick}
                                    onEventClick={handleEditEvent}
                                />
                            </section>
                            <section className="flex-[0_0_60%] min-h-0 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 shadow-sm p-3 overflow-hidden">
                                <div className="flex items-center justify-between mb-3">
                                    <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">All Task</h2>
                                </div>
                                <BoardView
                                    onTaskClick={handleTaskClick}
                                    onAddTask={handleAddTask}
                                    onTaskMove={handleTaskMove}
                                    externalTasks={todayTasks}
                                    onEditTask={handleEditTask}
                                    columns={teamColumns as any}
                                    onColumnMove={() => { }} // Disabled for fixed team columns
                                    onAddColumn={() => { }}  // Disabled
                                    onEditColumn={() => { }} // Disabled
                                    onDeleteColumn={() => { }} // Disabled
                                    compact
                                    readOnly={readOnlyMode}
                                />
                            </section>
                        </div>
                    )}
                </div>
            </section>
        </div>
    )
}

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
export default function TasksPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <TasksPageContent />
        </Suspense>
    );
}
