'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { Search, Plus, MoreHorizontal, Clock, UserPlus, Table, ChartGantt, Columns, SlidersHorizontal, FileSpreadsheet, Calendar as CalendarIcon, Kanban as KanbanIcon, Filter } from "lucide-react"
import { TimelineView } from "@/components/modules/tasks/TimelineView"
import { BoardView } from "@/components/modules/tasks/BoardView"
import { TaskModal } from "@/components/modules/tasks/TaskModal"
import { CreateTaskModal } from "@/components/modules/tasks/CreateTaskModal"
import { Task, TaskStatus, CURRENT_USER } from "@/components/modules/tasks/types"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export default function TasksPage() {
    const searchParams = useSearchParams()
    const view = searchParams.get('tab') || 'kanban'

    // Modal de Detalhamento (edição completa)
    const [selectedTask, setSelectedTask] = useState<Task | null>(null)
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)

    // Modal de Criação (formulário simples)
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [createModalStatus, setCreateModalStatus] = useState<TaskStatus>('todo')
    const [editingTask, setEditingTask] = useState<Task | null>(null)

    // Lista de tarefas (gerenciada para persistir novas criações)
    const [tasks, setTasks] = useState<Task[]>([])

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

    // Callback quando uma tarefa é criada
    const handleTaskCreate = (newTask: Task) => {
        if (editingTask) {
            // Atualizando tarefa existente (se veio do menu Editar)
            setTasks(prev => prev.map(t => t.id === editingTask.id ? newTask : t))
        } else {
            // Criando nova tarefa
            setTasks(prev => [...prev, newTask])
        }
        setEditingTask(null)
        setIsCreateModalOpen(false)
    }

    // Callback quando uma tarefa é atualizada
    const handleTaskUpdate = (updatedTask: Task) => {
        setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t))
    }

    return (
        <div className="flex flex-col py-2 max-w-[1600px] mx-auto w-full gap-4 bg-white dark:bg-slate-950 h-full overflow-y-auto px-1">

            {/* Modal de Detalhamento (edição completa) */}
            <TaskModal
                task={selectedTask}
                isOpen={isDetailModalOpen}
                onClose={() => setIsDetailModalOpen(false)}
                onUpdate={handleTaskUpdate}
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

            {/* Page Header Info - Title moved to Primary Header, Controls simplified */}
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-0 px-1 mt-2">
                <div className="flex items-center gap-4">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white">Tarefas Ativas</h1>
                    <div className="flex items-center gap-2 text-xs text-gray-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-full">
                        <Clock className="h-3 w-3" />
                        <span>Atualizado agora</span>
                    </div>
                </div>

                <div className="flex items-center gap-4 mt-4 md:mt-0">
                    {/* Avatar Group */}
                    <div className="flex -space-x-2">
                        <Avatar className="h-7 w-7 border-2 border-white dark:border-slate-900 shadow-sm">
                            <AvatarImage src={CURRENT_USER.avatar} />
                            <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                        </Avatar>
                    </div>

                    <div className="h-4 w-px bg-slate-200" />

                    <div className="flex items-center gap-2">
                        <button className="text-slate-600 hover:text-slate-900 dark:text-slate-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
                            <UserPlus className="h-4 w-4" />
                        </button>
                        <button className="text-slate-600 hover:text-slate-900 dark:text-slate-400 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
                            <SlidersHorizontal className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* SECTION: Main View Area */}
            <section className="flex-1">
                <div className="pb-10">
                    {(view === 'kanban' || view === 'board') && (
                        <BoardView
                            onTaskClick={handleTaskClick}
                            onAddTask={handleAddTask}
                            externalTasks={tasks}
                            onEditTask={handleEditTask}
                        />
                    )}
                    {view === 'timeline' && <TimelineView onTaskClick={handleTaskClick} />}
                    {(view === 'spreadsheet' || view === 'list') && (
                        <div className="h-[500px] flex items-center justify-center text-slate-400 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex flex-col items-center gap-3">
                                <Table className="h-8 w-8 opacity-20" />
                                <p className="text-sm font-medium">Visão de Planilha em Desenvolvimento</p>
                            </div>
                        </div>
                    )}
                </div>
            </section>
        </div>
    )
}
