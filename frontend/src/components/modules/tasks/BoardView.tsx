'use client'

import { useState, useEffect } from 'react'
import { DndContext, DragOverlay, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragStartEvent, DragOverEvent, DragEndEvent } from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Task, TaskStatus, CURRENT_USER } from './types'
import { BoardColumnResponse } from '@/api/tasks'
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { MoreHorizontal, Plus, Link2 as LinkIcon, MessageSquare, Circle, CheckCircle2, RotateCw, BarChart2, Loader2, GripVertical, Pencil, Copy, Trash2, PlusCircle } from "lucide-react"
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogClose,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

// --- Helper para Estilos das Colunas ---
const getColumnStyles = (id: TaskStatus) => {
    switch (id) {
        case 'todo': return {
            bg: 'bg-white', text: 'text-slate-700',
            icon: <Circle className="h-4 w-4 text-slate-400" />,
            badge: 'bg-slate-100 text-slate-500'
        }
        case 'in_progress': return {
            bg: 'bg-blue-50', text: 'text-blue-600',
            icon: <Loader2 className="h-4 w-4 text-blue-500" />,
            badge: 'bg-white border-gray-200 text-gray-400'
        }
        case 'review': return {
            bg: 'bg-orange-50', text: 'text-orange-600',
            icon: <RotateCw className="h-4 w-4 text-orange-500" />,
            badge: 'bg-white border-gray-200 text-gray-400'
        }
        case 'done': return {
            bg: 'bg-green-50', text: 'text-green-600',
            icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
            badge: 'bg-white border-gray-200 text-gray-400'
        }
        default: return { bg: 'bg-gray-50', text: 'text-gray-500', icon: null, badge: '' }
    }
}

// --- Progresso baseado no Status ---
const getProgressByStatus = (status: TaskStatus): number => {
    switch (status) {
        case 'done': return 100;
        case 'review': return 55;
        case 'in_progress': return 25;
        default: return 0;
    }
};

// --- Card de Tarefa Arrastável ---
interface TaskCardProps {
    task: Task;
    onClick?: (task: Task) => void;
    onEdit?: (task: Task) => void;
    onDuplicate?: (task: Task) => void;
    onDelete?: (task: Task) => void;
    compact?: boolean;
    readOnly?: boolean;
}

function TaskCard({ task, onClick, onEdit, onDuplicate, onDelete, compact = false, readOnly = false }: TaskCardProps) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, data: { type: 'Task', task } })

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    }

    if (isDragging) {
        return (
            <div ref={setNodeRef} style={style} className="bg-slate-50 dark:bg-slate-800 opacity-50 border border-dashed border-slate-300 dark:border-slate-700 h-[140px] rounded-xl"></div>
        )
    }

    const progress = getProgressByStatus(task.status);

    // Estilo da Tag baseado no ID
    const getTagStyle = () => {
        const num = parseInt(task.id.replace(/\D/g, '')) || 0;
        if (num % 3 === 0) return 'bg-blue-50 text-blue-600 border-blue-100';
        if (num % 3 === 1) return 'bg-red-50 text-red-600 border-red-100';
        return 'bg-gray-50 text-gray-600 border-gray-200';
    }

    // Cores da barra de progresso
    const getProgressColor = () => {
        if (task.status === 'done') return 'bg-green-500';
        if (task.status === 'review') return 'bg-orange-500';
        if (task.status === 'in_progress') return 'bg-blue-500';
        return 'bg-gray-300';
    }

    // Data formatada (real)
    const formattedDate = task.dueDate
        ? format(new Date(task.dueDate), "dd 'de' MMM, yyyy", { locale: ptBR })
        : format(new Date(), "dd 'de' MMM, yyyy", { locale: ptBR });

    const isLockedByOther = task.editLockUserId && task.editLockUserId !== CURRENT_USER.id

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...(!readOnly ? listeners : {})}
            onClick={() => {
                if (!isDragging && onClick) onClick(task);
            }}
            className={`bg-white ${compact ? 'p-3' : 'p-4'} rounded-xl border border-gray-200 shadow-sm transition-all ${readOnly ? 'opacity-60 cursor-not-allowed' : 'hover:shadow-md cursor-pointer active:cursor-grabbing group'}`}
        >
            <div className="flex justify-between items-start mb-2">
                <span className={`text-xs font-semibold text-gray-500 truncate ${compact ? 'max-w-[96px]' : 'max-w-[120px]'}`}>{task.project || 'Projeto'}</span>

                {/* Menu de contexto do Card */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <button className={`h-6 w-6 flex items-center justify-center rounded transition-colors ${readOnly ? 'text-gray-200' : 'text-gray-300 hover:text-gray-600 hover:bg-gray-100'}`}>
                                <MoreHorizontal className="h-4 w-4" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); if (!readOnly) onEdit?.(task); }}
                                className={`gap-2 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Pencil className="h-4 w-4" />
                                Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); if (!readOnly) onDuplicate?.(task); }}
                                className={`gap-2 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Copy className="h-4 w-4" />
                                Duplicar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); if (!readOnly) onDelete?.(task); }}
                                className={`gap-2 text-red-600 focus:text-red-600 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Trash2 className="h-4 w-4" />
                                Remover
                            </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <div className={compact ? "mb-2" : "mb-3"}>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1.5 rounded border ${getTagStyle()}`}>
                    <BarChart2 className="h-3 w-3" />
                    {formattedDate}
                </span>
            </div>

            <h3 className={`font-bold text-gray-900 ${compact ? 'text-[13px]' : 'text-sm'} ${compact ? 'mb-3' : 'mb-4'} line-clamp-2`}>{task.title}</h3>

            {isLockedByOther && (
                <div className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-amber-600 bg-amber-50 border border-amber-100 rounded px-2 py-1">
                    Em edicao por outro usuario
                </div>
            )}

            {/* Barra de Progresso - Oculta para A Fazer */}
            {task.status !== 'todo' && (
                <div className="mb-4">
                    <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                        <span>Progresso: {progress}%</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5">
                        <div className={`h-1.5 rounded-full ${getProgressColor()}`} style={{ width: `${progress}%` }} />
                    </div>
                </div>
            )}

            <div className="flex justify-between items-center mt-auto pt-1">
                <div className="flex -space-x-2">
                    {task.assignees.length > 0 ? (
                        <>
                            {task.assignees.slice(0, 3).map((u, i) => (
                                <Avatar key={u.id || i} className="w-7 h-7 rounded-full border-2 border-white">
                                    <AvatarImage src={u.avatar} />
                                    <AvatarFallback>{u.name?.[0] || 'U'}</AvatarFallback>
                                </Avatar>
                            ))}
                            {task.assignees.length > 3 && (
                                <div className="w-7 h-7 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-[10px] font-semibold text-gray-600">
                                    +{task.assignees.length - 3}
                                </div>
                            )}
                        </>
                    ) : (
                        // Se não houver assignees, mostrar o usuário atual
                        <Avatar className="w-7 h-7 rounded-full border-2 border-white">
                            <AvatarImage src={CURRENT_USER.avatar} />
                            <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                        </Avatar>
                    )}
                </div>
                <div className="flex items-center gap-3 text-gray-400 text-xs">
                    <div className="flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" /> {task.comments?.length || 0}</div>
                    <div className="flex items-center gap-1"><LinkIcon className="h-3.5 w-3.5" /> {task.attachments?.length || 0}</div>
                </div>
            </div>
        </div>
    )
}

// --- Coluna Arrastável ---
interface ColumnData extends BoardColumnResponse { }

interface ColumnProps {
    column: ColumnData;
    tasks: Task[];
    onTaskClick: (task: Task) => void;
    onAddTask: (status: TaskStatus) => void;
    onEditTask?: (task: Task) => void;
    onDuplicateTask?: (task: Task) => void;
    onDeleteTask?: (task: Task) => void;
    onEditColumn?: (column: ColumnData) => void;
    onDuplicateColumn?: (column: ColumnData) => void;
    onDeleteColumn?: (column: ColumnData) => void;
    compact?: boolean;
    readOnly?: boolean;
}

function Column({ column, tasks, onTaskClick, onAddTask, onEditTask, onDuplicateTask, onDeleteTask, onEditColumn, onDuplicateColumn, onDeleteColumn, compact = false, readOnly = false }: ColumnProps) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: column.id,
        data: { type: 'Column', column }
    })

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    }

    const styles = getColumnStyles(column.id);

    if (isDragging) {
        return (
            <div ref={setNodeRef} style={style} className="flex flex-col h-full w-full min-w-[216px] gap-4 opacity-40 border-2 border-dashed border-slate-300 rounded-xl p-2"></div>
        )
    }

    return (
        <div ref={setNodeRef} style={style} className={`flex flex-col h-full ${compact ? 'w-[216px]' : 'w-[280px]'} shrink-0 gap-4`}>
            {/* Header da Coluna */}
            <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                    {/* Grip para arrastar coluna */}
                    {!readOnly && (
                        <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 p-0.5">
                            <GripVertical className="h-4 w-4" />
                        </button>
                    )}
                    {styles.icon}
                    <span className={`font-bold text-xs px-2 py-0.5 rounded ${styles.bg} ${styles.text}`}>{column.title}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded ${styles.badge}`}>{tasks.length}</span>
                </div>
                <div className="flex gap-1 text-gray-400">
                    {/* Menu de contexto da Coluna */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className={`h-6 w-6 flex items-center justify-center rounded transition-colors ${readOnly ? 'text-gray-200' : 'hover:text-gray-600 hover:bg-gray-100'}`}>
                                <MoreHorizontal className="h-4 w-4" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                                onClick={() => { if (!readOnly) onEditColumn?.(column) }}
                                className={`gap-2 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Pencil className="h-4 w-4" />
                                Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => { if (!readOnly) onDuplicateColumn?.(column) }}
                                className={`gap-2 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Copy className="h-4 w-4" />
                                Duplicar
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={() => { if (!readOnly) onDeleteColumn?.(column) }}
                                className={`gap-2 text-red-600 focus:text-red-600 ${readOnly ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                disabled={readOnly}
                            >
                                <Trash2 className="h-4 w-4" />
                                Remover
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <button
                        onClick={() => { if (!readOnly) onAddTask(column.id) }}
                        className={`p-0.5 rounded transition-colors ${readOnly ? 'text-gray-200 cursor-not-allowed' : 'hover:text-gray-600 cursor-pointer hover:bg-slate-100'}`}
                        disabled={readOnly}
                    >
                        <Plus className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Lista de Tarefas */}
            <div className="flex-1 flex flex-col gap-4 overflow-y-auto pb-4">
                <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    {tasks.map(task => (
                        <TaskCard
                            key={task.id}
                            task={task}
                            onClick={onTaskClick}
                            onEdit={onEditTask}
                            onDuplicate={onDuplicateTask}
                            onDelete={onDeleteTask}
                            compact={compact}
                            readOnly={readOnly}
                        />
                    ))}
                </SortableContext>
            </div>
        </div>
    )
}

// --- Componente Principal do Board ---
interface BoardViewProps {
    onTaskClick: (task: Task) => void;
    onTaskMove?: (task: Task, newStatus: TaskStatus) => void;
    onAddTask: (status: TaskStatus) => void;
    externalTasks?: Task[];
    onEditTask?: (task: Task) => void;

    // Columns (Persistent)
    columns?: BoardColumnResponse[];
    onColumnMove?: (activeId: string, overId: string) => void;
    onAddColumn?: (title: string) => void;
    onEditColumn?: (columnId: string, title: string) => void;
    onDeleteColumn?: (columnId: string) => void;

    readOnly?: boolean;   // Disable drag & drop
    compact?: boolean;    // Use narrower columns (280px)
}

export function BoardView({
    onTaskClick,
    onAddTask,
    onTaskMove,
    externalTasks = [],
    onEditTask,
    columns = [],
    onColumnMove,
    onAddColumn,
    onEditColumn,
    onDeleteColumn,
    readOnly = false,
    compact = false
}: BoardViewProps) {
    const [tasks, setTasks] = useState<Task[]>(externalTasks)
    const [activeTask, setActiveTask] = useState<Task | null>(null)
    const [activeColumn, setActiveColumn] = useState<BoardColumnResponse | null>(null)
    const [columnToDelete, setColumnToDelete] = useState<BoardColumnResponse | null>(null)
    const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
    const [isAddColumnOpen, setIsAddColumnOpen] = useState(false)
    const [newColumnTitle, setNewColumnTitle] = useState('')
    const [addColumnError, setAddColumnError] = useState(false)
    const [columnToRename, setColumnToRename] = useState<BoardColumnResponse | null>(null)
    const [renameColumnTitle, setRenameColumnTitle] = useState('')
    const [renameColumnError, setRenameColumnError] = useState(false)

    // Sincronizar tarefas externas quando elas mudam
    useEffect(() => {
        setTasks(externalTasks)
    }, [externalTasks])

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8,
            },
        }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    )

    // --- Handlers para Cards ---
    const handleEditTask = (task: Task) => {
        // Abre o modal de criação/edição para editar
        if (onEditTask) {
            onEditTask(task);
        } else {
            onAddTask(task.status); // Fallback: abre criação com o status atual
        }
    }

    const handleDuplicateTask = (task: Task) => {
        const duplicatedTask: Task = {
            ...task,
            id: `${task.id}_copy_${Date.now()}`,
            title: `${task.title} (Cópia)`,
        }
        setTasks(prev => [...prev, duplicatedTask])
    }

    const handleDeleteTask = (task: Task) => {
        setTaskToDelete(task)
    }

    const confirmDeleteTask = () => {
        if (taskToDelete) {
            setTasks(prev => prev.filter(t => t.id !== taskToDelete.id))
            setTaskToDelete(null)
            // Aqui você chamaria a API para deletar se estiver integrado
        }
    }

    // --- Handlers para Colunas ---
    const handleEditColumn = (column: BoardColumnResponse) => {
        setColumnToRename(column)
        setRenameColumnTitle(column.title)
        setRenameColumnError(false)
    }

    const closeAddColumnModal = () => {
        setIsAddColumnOpen(false)
        setNewColumnTitle('')
        setAddColumnError(false)
    }

    const closeRenameColumnModal = () => {
        setColumnToRename(null)
        setRenameColumnTitle('')
        setRenameColumnError(false)
    }

    const handleDuplicateColumn = (column: ColumnData) => {
        // Criar novo status único para a coluna duplicada
        const newId = `${column.id}_copy` as TaskStatus
        const newColumn: ColumnData = {
            id: newId,
            title: `${column.title} (Cópia)`
        }
        // Duplicar também as tarefas dessa coluna
        const duplicatedTasks = tasks
            .filter(t => t.status === column.id)
            .map(t => ({ ...t, id: `${t.id}_dup_${Date.now()}`, status: newId }))

        setColumns(prev => [...prev, newColumn])
        setTasks(prev => [...prev, ...duplicatedTasks])
    }

    const handleDeleteColumn = (column: ColumnData) => {
        setColumnToDelete(column)
    }

    const confirmDeleteColumn = () => {
        if (columnToDelete && onDeleteColumn) {
            onDeleteColumn(columnToDelete.id)
            setColumnToDelete(null)
        }
    }

    // --- Adicionar Nova Coluna ---
    const handleAddColumn = () => {
        setIsAddColumnOpen(true)
        setNewColumnTitle('')
        setAddColumnError(false)
    }

    function handleDragStart(event: DragStartEvent) {
        const { active } = event
        if (active.data.current?.type === 'Task') {
            setActiveTask(active.data.current.task)
        }
        if (active.data.current?.type === 'Column') {
            setActiveColumn(active.data.current.column)
        }
    }

    function handleDragOver(event: DragOverEvent) {
        const { active, over } = event
        if (!over) return

        const activeId = active.id
        const isActiveTask = active.data.current?.type === 'Task'

        if (!isActiveTask) return

        // Mover tarefa para outra coluna
        if (over.data.current?.type === 'Column') {
            const overColumnId = over.id as TaskStatus
            if (activeTask && activeTask.status !== overColumnId) {
                setTasks((tasks) => {
                    const activeIndex = tasks.findIndex((t) => t.id === activeId);
                    const newTasks = [...tasks];
                    newTasks[activeIndex] = { ...newTasks[activeIndex], status: overColumnId };
                    return newTasks;
                });
            }
        }

        // Reordenar tarefas dentro da mesma coluna
        if (over.data.current?.type === 'Task') {
            const overTask = over.data.current.task as Task;
            if (activeTask && activeTask.id !== overTask.id) {
                setTasks((tasks) => {
                    const activeIndex = tasks.findIndex((t) => t.id === activeTask.id);
                    const overIndex = tasks.findIndex((t) => t.id === overTask.id);

                    // Se a tarefa está mudando de coluna
                    if (tasks[activeIndex].status !== overTask.status) {
                        const newTasks = [...tasks];
                        newTasks[activeIndex] = { ...newTasks[activeIndex], status: overTask.status };
                        return arrayMove(newTasks, activeIndex, overIndex);
                    }

                    return arrayMove(tasks, activeIndex, overIndex);
                });
            }
        }
    }

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event

        // Persistir mudança de status (Drag & Drop)
        if (active.data.current?.type === 'Task') {
            const task = active.data.current.task as Task

            // Determinar nova coluna (status)
            let newStatus = task.status

            if (over?.data.current?.type === 'Column') {
                newStatus = over.id as TaskStatus
            } else if (over?.data.current?.type === 'Task') {
                const overTask = over.data.current.task as Task
                newStatus = overTask.status
            }

            // Se o status mudou, chamar callback
            if (newStatus !== task.status && onTaskMove) {
                // Atualização otimista já ocorreu no onDragOver
                onTaskMove(task, newStatus)
            }
        }

        // Reordenar colunas
        if (active.data.current?.type === 'Column' && over?.data.current?.type === 'Column') {
            const activeColumnId = active.id as TaskStatus
            const overColumnId = over.id as TaskStatus

            if (activeColumnId !== overColumnId && onColumnMove) {
                onColumnMove(String(activeColumnId), String(overColumnId))
            }
        }

        setActiveTask(null)
        setActiveColumn(null)
    }

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
        >
            <SortableContext items={columns.map(c => c.id)} strategy={horizontalListSortingStrategy}>
                <div className={`flex gap-6 pb-2 ${!readOnly ? 'overflow-x-auto' : ''} h-[calc(100vh-130px)] items-start`}>
                    {columns.map(col => (
                        <Column
                            key={col.id}
                            column={col}
                            tasks={tasks.filter(t => t.status === col.id)}
                            onTaskClick={onTaskClick}
                            onAddTask={onAddTask}
                            onEditTask={handleEditTask}
                            onDuplicateTask={handleDuplicateTask}
                            onDeleteTask={handleDeleteTask}
                            onEditColumn={handleEditColumn}
                            onDuplicateColumn={handleDuplicateColumn}
                            onDeleteColumn={handleDeleteColumn}
                            compact={compact}
                            readOnly={readOnly}
                        />
                    ))}

                    {/* Botão Adicionar Novo Quadro */}
                    {!readOnly && (
                        <button
                            onClick={handleAddColumn}
                            className={`flex-shrink-0 flex flex-col items-center justify-center ${compact ? 'w-[240px]' : 'w-[280px]'} h-[100px] border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-slate-400 hover:text-slate-600 hover:border-slate-300 transition-colors gap-2`}
                        >
                            <PlusCircle className="h-6 w-6" />
                            <span className="text-sm font-medium">Adicionar Quadro</span>
                        </button>
                    )}
                </div>
            </SortableContext>

            <DragOverlay>
                {activeTask ? <TaskCard task={activeTask} /> : null}
                {activeColumn ? (
                    <div className="flex flex-col h-full w-[280px] shrink-0 gap-4 bg-white/80 backdrop-blur border border-slate-200 rounded-xl p-4 shadow-lg">
                        <div className="flex items-center gap-2">
                            {getColumnStyles(activeColumn.id).icon}
                            <span className="font-bold text-sm">{activeColumn.title}</span>
                        </div>
                    </div>
                ) : null}
            </DragOverlay>

            <Dialog open={!!columnToDelete} onOpenChange={(open) => !open && setColumnToDelete(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Excluir Quadro</DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja remover o quadro "{columnToDelete?.title}"?
                            Todas as tarefas serão movidas automaticamente para "A Fazer".
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline">Cancelar</Button>
                        </DialogClose>
                        <Button variant="destructive" onClick={confirmDeleteColumn}>
                            Excluir
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!taskToDelete} onOpenChange={(open) => !open && setTaskToDelete(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Excluir Tarefa</DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja remover a tarefa "{taskToDelete?.title}"?
                            Esta ação não pode ser desfeita.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline">Cancelar</Button>
                        </DialogClose>
                        <Button variant="destructive" onClick={confirmDeleteTask}>
                            Excluir
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isAddColumnOpen} onOpenChange={(open) => !open && closeAddColumnModal()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Novo Quadro</DialogTitle>
                        <DialogDescription>Digite o nome da nova coluna do Kanban.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Input
                            value={newColumnTitle}
                            onChange={(e) => {
                                setNewColumnTitle(e.target.value)
                                setAddColumnError(false)
                            }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return
                                e.preventDefault()
                                if (!newColumnTitle.trim()) {
                                    setAddColumnError(true)
                                    return
                                }
                                if (onAddColumn) {
                                    onAddColumn(newColumnTitle.trim())
                                }
                                setIsAddColumnOpen(false)
                            }}
                            placeholder="Ex: Em Aprovação"
                            className={addColumnError ? "border-red-500" : ""}
                            autoFocus
                        />
                        {addColumnError && (
                            <p className="text-xs text-red-500">Título é obrigatório.</p>
                        )}
                    </div>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline" onClick={closeAddColumnModal}>
                                Cancelar
                            </Button>
                        </DialogClose>
                        <Button
                            onClick={() => {
                                if (!newColumnTitle.trim()) {
                                    setAddColumnError(true)
                                    return
                                }
                                if (onAddColumn) {
                                    onAddColumn(newColumnTitle.trim())
                                }
                                closeAddColumnModal()
                            }}
                        >
                            Criar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!columnToRename} onOpenChange={(open) => !open && closeRenameColumnModal()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Renomear Quadro</DialogTitle>
                        <DialogDescription>Atualize o nome da coluna selecionada.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <Input
                            value={renameColumnTitle}
                            onChange={(e) => {
                                setRenameColumnTitle(e.target.value)
                                setRenameColumnError(false)
                            }}
                            onKeyDown={(e) => {
                                if (e.key !== 'Enter') return
                                e.preventDefault()
                                if (!renameColumnTitle.trim()) {
                                    setRenameColumnError(true)
                                    return
                                }
                                if (columnToRename && onEditColumn) {
                                    onEditColumn(columnToRename.id, renameColumnTitle.trim())
                                }
                                setColumnToRename(null)
                            }}
                            placeholder="Nome do quadro"
                            className={renameColumnError ? "border-red-500" : ""}
                            autoFocus
                        />
                        {renameColumnError && (
                            <p className="text-xs text-red-500">Título é obrigatório.</p>
                        )}
                    </div>
                    <DialogFooter>
                        <DialogClose asChild>
                            <Button variant="outline" onClick={closeRenameColumnModal}>
                                Cancelar
                            </Button>
                        </DialogClose>
                        <Button
                            onClick={() => {
                                if (!renameColumnTitle.trim()) {
                                    setRenameColumnError(true)
                                    return
                                }
                                if (columnToRename && onEditColumn) {
                                    onEditColumn(columnToRename.id, renameColumnTitle.trim())
                                }
                                closeRenameColumnModal()
                            }}
                        >
                            Salvar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </DndContext>
    )
}
