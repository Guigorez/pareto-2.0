'use client'

import { useState, useRef, useEffect } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import {
    X,
    Plus,
    CheckCircle2,
    Loader2,
    Calendar as CalendarIcon,
    User as UserIcon,
    Users,
    Tag,
    ChevronDown,
    Flag,
    AlignLeft,
    Paperclip,
    CheckSquare,
    MessageSquare,
    RotateCw,
    Circle,
    ListTodo
} from "lucide-react"
import { Task, CURRENT_USER, User, TaskStatus, Subtask, Attachment, Comment, TaskScope } from './types'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { cn } from "@/lib/utils"

// Labels disponíveis
const AVAILABLE_LABELS = [
    { id: 'design', name: 'Design', color: 'bg-purple-500' },
    { id: 'dev', name: 'Desenvolvimento', color: 'bg-blue-500' },
    { id: 'bug', name: 'Bug', color: 'bg-red-500' },
    { id: 'feature', name: 'Feature', color: 'bg-green-500' },
    { id: 'urgent', name: 'Urgente', color: 'bg-orange-500' },
    { id: 'dashboard', name: 'Dashboard', color: 'bg-teal-500' },
]

// Membros disponíveis
const AVAILABLE_MEMBERS: User[] = [
    CURRENT_USER,
    { id: '2', name: 'João Silva', avatar: 'https://i.pravatar.cc/150?u=2' },
    { id: '3', name: 'Maria Santos', avatar: 'https://i.pravatar.cc/150?u=3' },
    { id: '4', name: 'Pedro Costa', avatar: 'https://i.pravatar.cc/150?u=4' },
]

// Seções adicionais disponíveis
const ADDITIONAL_SECTIONS = [
    { id: 'checklist', name: 'Checklist', icon: CheckSquare },
    { id: 'attachments', name: 'Anexos', icon: Paperclip },
    { id: 'subtasks', name: 'Subtarefas', icon: ListTodo },
]

interface CreateTaskModalProps {
    isOpen: boolean
    onClose: () => void
    onCreate: (task: Task) => void
    initialStatus?: TaskStatus
    editingTask?: Task | null
    defaultScope?: TaskScope
    defaultOwnerId?: string
    defaultTeamId?: string
}

export function CreateTaskModal({
    isOpen,
    onClose,
    onCreate,
    initialStatus = 'todo',
    editingTask,
    defaultScope = 'general',
    defaultOwnerId = CURRENT_USER.id,
    defaultTeamId = 'team_default'
}: CreateTaskModalProps) {
    const [title, setTitle] = useState('')
    const [titleError, setTitleError] = useState(false)
    const [status, setStatus] = useState<TaskStatus>(initialStatus)
    const [dueDate, setDueDate] = useState<Date | undefined>(new Date())
    const [assignees, setAssignees] = useState<User[]>([])
    const [selectedTag, setSelectedTag] = useState('Dashboard')
    const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium')
    const [description, setDescription] = useState('')
    const [comment, setComment] = useState('')
    const [visibilityScope, setVisibilityScope] = useState<TaskScope>(defaultScope)
    const [ownerId, setOwnerId] = useState<string | undefined>(defaultOwnerId)
    const [teamId, setTeamId] = useState<string | undefined>(defaultTeamId)
    const [showMemberPopover, setShowMemberPopover] = useState(false)
    const [showSectionPopover, setShowSectionPopover] = useState(false)
    const [activeSections, setActiveSections] = useState<string[]>([])
    const [subtasks, setSubtasks] = useState<Subtask[]>([])
    const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
    const [attachments, setAttachments] = useState<Attachment[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)
    const titleInputRef = useRef<HTMLInputElement>(null)

    // Pré-preencher formulário quando editando uma tarefa existente
    useEffect(() => {
        if (editingTask) {
            setTitle(editingTask.title || '')
            setStatus(editingTask.status)
            setDueDate(editingTask.dueDate ? new Date(editingTask.dueDate) : new Date())
            setAssignees(editingTask.assignees || [])
            setSelectedTag(editingTask.tags?.[0] || 'Dashboard')
            setPriority(editingTask.priority || 'medium')
            setDescription(editingTask.description || '')
            setVisibilityScope(editingTask.visibilityScope || defaultScope)
            setOwnerId(editingTask.ownerId || defaultOwnerId)
            setTeamId(editingTask.teamId || defaultTeamId)
            setSubtasks(editingTask.subtasks || [])
            setAttachments(editingTask.attachments || [])
            // Ativar seções que têm dados
            const sections: string[] = []
            if (editingTask.subtasks && editingTask.subtasks.length > 0) sections.push('checklist')
            if (editingTask.attachments && editingTask.attachments.length > 0) sections.push('attachments')
            setActiveSections(sections)
        } else {
            // Reset para valores default quando criando nova tarefa
            setTitle('')
            setTitleError(false)
            setStatus(initialStatus)
            setDueDate(new Date())
            setAssignees([])
            setSelectedTag('Dashboard')
            setPriority('medium')
            setDescription('')
            setVisibilityScope(defaultScope)
            setOwnerId(defaultOwnerId)
            setTeamId(defaultTeamId)
            setSubtasks([])
            setAttachments([])
            setActiveSections([])
        }
    }, [editingTask, initialStatus, isOpen])

    const resetForm = () => {
        setTitle('')
        setTitleError(false)
        setStatus(initialStatus)
        setDueDate(new Date())
        setAssignees([])
        setSelectedTag('Dashboard')
        setPriority('medium')
        setDescription('')
        setComment('')
        setVisibilityScope(defaultScope)
        setOwnerId(defaultOwnerId)
        setTeamId(defaultTeamId)
        setActiveSections([])
        setSubtasks([])
        setAttachments([])
    }

    const handleCreate = () => {
        if (!title.trim()) {
            setTitleError(true)
            titleInputRef.current?.focus()
            return
        }

        const newTask: Task = {
            id: editingTask?.id || `task_${Date.now()}`,
            title: title.trim(),
            status,
            priority,
            project: editingTask?.project || 'Projeto Principal',
            startDate: editingTask?.startDate || new Date().toISOString(),
            dueDate: dueDate?.toISOString() || new Date().toISOString(),
            visibilityScope,
            ownerId: visibilityScope === 'personal' ? ownerId : undefined,
            teamId: visibilityScope === 'team' ? teamId : undefined,
            assignees,
            tags: [selectedTag],
            comments: comment.trim() ? [
                ...(editingTask?.comments || []),
                {
                    id: `comment_${Date.now()}`,
                    userId: CURRENT_USER.id,
                    text: comment.trim(),
                    createdAt: new Date().toISOString()
                }
            ] : (editingTask?.comments || []),
            attachments,
            description,
            subtasks
        }

        onCreate(newTask)
        resetForm()
        onClose()
    }

    const addMember = (member: User) => {
        if (!assignees.find(a => a.id === member.id)) {
            setAssignees([...assignees, member])
        }
        setShowMemberPopover(false)
    }

    const removeMember = (memberId: string) => {
        setAssignees(assignees.filter(a => a.id !== memberId))
    }

    const toggleSection = (sectionId: string) => {
        if (activeSections.includes(sectionId)) {
            setActiveSections(activeSections.filter(s => s !== sectionId))
        } else {
            setActiveSections([...activeSections, sectionId])
        }
        setShowSectionPopover(false)
    }

    const addSubtask = () => {
        if (!newSubtaskTitle.trim()) return
        setSubtasks([...subtasks, {
            id: `subtask_${Date.now()}`,
            title: newSubtaskTitle.trim(),
            completed: false
        }])
        setNewSubtaskTitle('')
    }

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files
        if (!files) return

        const newAttachments: Attachment[] = Array.from(files).map(file => ({
            id: `attach_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            name: file.name,
            url: URL.createObjectURL(file),
            type: file.type.startsWith('image/') ? 'image' : 'file'
        }))

        setAttachments([...attachments, ...newAttachments])
    }

    const getStatusIcon = (s: TaskStatus) => {
        switch (s) {
            case 'todo': return <Circle className="h-4 w-4 text-slate-400" />
            case 'in_progress': return <Loader2 className="h-4 w-4 text-blue-500" />
            case 'review': return <RotateCw className="h-4 w-4 text-orange-500" />
            case 'done': return <CheckCircle2 className="h-4 w-4 text-green-500" />
            default: return <Circle className="h-4 w-4" />
        }
    }

    const getStatusLabel = (s: TaskStatus) => {
        switch (s) {
            case 'todo': return 'A Fazer'
            case 'in_progress': return 'Em Progresso'
            case 'review': return 'Em Revisão'
            case 'done': return 'Concluído'
            default: return s
        }
    }

    const getPriorityStyles = (p: string) => {
        switch (p) {
            case 'urgent': return "bg-red-50 text-red-600 border-red-200"
            case 'high': return "bg-orange-50 text-orange-600 border-orange-200"
            case 'medium': return "bg-blue-50 text-blue-600 border-blue-200"
            default: return "bg-gray-50 text-gray-600 border-gray-200"
        }
    }

    const getPriorityLabel = (p: string) => {
        switch (p) {
            case 'urgent': return 'Urgente'
            case 'high': return 'Alta'
            case 'medium': return 'Média'
            case 'low': return 'Baixa'
            default: return p
        }
    }

    const getMemberColor = (index: number) => {
        const colors = [
            'bg-green-100 text-green-700 border-green-200',
            'bg-orange-100 text-orange-700 border-orange-200',
            'bg-purple-100 text-purple-700 border-purple-200',
            'bg-blue-100 text-blue-700 border-blue-200',
        ]
        return colors[index % colors.length]
    }

    const getScopeLabel = (s: TaskScope) => {
        switch (s) {
            case 'general': return 'Geral'
            case 'team': return 'Equipe'
            case 'personal': return 'Individual'
            default: return s
        }
    }

    const handleClose = () => {
        resetForm()
        onClose()
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="sm:max-w-[600px] p-0 gap-0 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden" showCloseButton={false}>
                <DialogTitle className="sr-only">{editingTask ? 'Editar Tarefa' : 'Criar Tarefa'}</DialogTitle>
                <DialogDescription className="sr-only">
                    {editingTask ? 'Edite os detalhes da tarefa selecionada.' : 'Preencha os dados para criar uma nova tarefa.'}
                </DialogDescription>

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <h2 className="text-xl font-bold text-gray-900 dark:text-white">{editingTask ? 'Editar Tarefa' : 'Criar Tarefa'}</h2>
                    </div>
                    <button
                        onClick={handleClose}
                        className="p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    >
                        <X className="h-5 w-5 text-gray-400" />
                    </button>
                </div>

                {/* Title Input */}
                <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-800">
                    <Input
                        ref={titleInputRef}
                        value={title}
                        onChange={(e) => {
                            setTitle(e.target.value)
                            if (titleError) setTitleError(false)
                        }}
                        placeholder="Nome da tarefa..."
                        className={cn(
                            "text-lg font-semibold border-none shadow-none p-0 h-auto focus-visible:ring-0 bg-transparent placeholder:text-gray-400",
                            titleError ? "text-red-600 placeholder:text-red-300" : ""
                        )}
                        autoFocus
                    />
                    {titleError && (
                        <p className="text-xs text-red-500 mt-2">Título é obrigatório.</p>
                    )}
                </div>

                {/* Form Content */}
                <div className="px-6 py-4 space-y-5">

                    {/* Status */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Status</span>
                        </div>
                        <Select value={status} onValueChange={(val) => setStatus(val as TaskStatus)}>
                            <SelectTrigger className="w-full h-10 border-gray-200 dark:border-slate-700 rounded-lg">
                                <div className="flex items-center gap-2">
                                    {getStatusIcon(status)}
                                    <span>{getStatusLabel(status)}</span>
                                </div>
                            </SelectTrigger>
                            <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                <SelectItem value="todo">A Fazer</SelectItem>
                                <SelectItem value="in_progress">Em Progresso</SelectItem>
                                <SelectItem value="review">Em Revisão</SelectItem>
                                <SelectItem value="done">Concluído</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Visibilidade */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <Users className="h-4 w-4" />
                            <span>Visibilidade</span>
                        </div>
                        <Select
                            value={visibilityScope}
                            onValueChange={(val) => setVisibilityScope(val as TaskScope)}
                        >
                            <SelectTrigger className="w-full h-10 border-gray-200 dark:border-slate-700 rounded-lg">
                                <SelectValue>{getScopeLabel(visibilityScope)}</SelectValue>
                            </SelectTrigger>
                            <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                <SelectItem value="general">Geral</SelectItem>
                                <SelectItem value="team">Equipe</SelectItem>
                                <SelectItem value="personal">Individual</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Due Date */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <CalendarIcon className="h-4 w-4" />
                            <span>Data de Entrega</span>
                        </div>
                        <Popover>
                            <PopoverTrigger asChild>
                                <button className="w-full h-10 px-3 border border-gray-200 dark:border-slate-700 rounded-lg text-left text-sm font-medium hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
                                    {dueDate ? format(dueDate, "dd 'de' MMMM, yyyy", { locale: ptBR }) : 'Selecionar data'}
                                </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                    mode="single"
                                    selected={dueDate}
                                    onSelect={setDueDate}
                                    locale={ptBR}
                                />
                            </PopoverContent>
                        </Popover>
                    </div>

                    {/* Assignees */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <UserIcon className="h-4 w-4" />
                            <span>Responsáveis</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {assignees.map((member, i) => (
                                <div
                                    key={member.id}
                                    className={cn(
                                        "flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm font-medium border",
                                        getMemberColor(i)
                                    )}
                                >
                                    {member.name.split(' ')[0]}
                                    <button onClick={() => removeMember(member.id)} className="hover:opacity-70">
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                            <Popover open={showMemberPopover} onOpenChange={setShowMemberPopover}>
                                <PopoverTrigger asChild>
                                    <button className="w-8 h-8 flex items-center justify-center rounded-full border-2 border-dashed border-gray-300 dark:border-slate-600 text-gray-400 hover:border-gray-500 hover:text-gray-600 transition-colors">
                                        <Plus className="h-4 w-4" />
                                    </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-56 p-2" align="start">
                                    <div className="space-y-1">
                                        {AVAILABLE_MEMBERS.filter(m => !assignees.find(a => a.id === m.id)).map(member => (
                                            <button
                                                key={member.id}
                                                onClick={() => addMember(member)}
                                                className="w-full flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                                            >
                                                <Avatar className="h-7 w-7">
                                                    <AvatarImage src={member.avatar} />
                                                    <AvatarFallback>{member.name[0]}</AvatarFallback>
                                                </Avatar>
                                                <span className="text-sm font-medium">{member.name}</span>
                                            </button>
                                        ))}
                                        {AVAILABLE_MEMBERS.filter(m => !assignees.find(a => a.id === m.id)).length === 0 && (
                                            <p className="text-sm text-gray-400 text-center py-2">Todos adicionados</p>
                                        )}
                                    </div>
                                </PopoverContent>
                            </Popover>
                        </div>
                    </div>

                    {/* Tags */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <Tag className="h-4 w-4" />
                            <span>Tags</span>
                        </div>
                        <Select value={selectedTag} onValueChange={setSelectedTag}>
                            <SelectTrigger className="w-full h-10 border-gray-200 dark:border-slate-700 rounded-lg">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                {AVAILABLE_LABELS.map(label => (
                                    <SelectItem key={label.id} value={label.name}>
                                        <div className="flex items-center gap-2">
                                            <div className={cn("w-3 h-3 rounded", label.color)} />
                                            {label.name}
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Priority */}
                    <div className="grid grid-cols-[140px_1fr] items-center gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium">
                            <Flag className="h-4 w-4" />
                            <span>Prioridade</span>
                        </div>
                        <div className="flex gap-2">
                            {(['low', 'medium', 'high', 'urgent'] as const).map(p => (
                                <button
                                    key={p}
                                    onClick={() => setPriority(p)}
                                    className={cn(
                                        "px-3 py-1.5 rounded-lg text-sm font-medium border transition-all",
                                        priority === p
                                            ? getPriorityStyles(p)
                                            : "bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100"
                                    )}
                                >
                                    {getPriorityLabel(p)}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Description */}
                    <div className="grid grid-cols-[140px_1fr] items-start gap-4">
                        <div className="flex items-center gap-2 text-gray-500 text-sm font-medium mt-2">
                            <AlignLeft className="h-4 w-4" />
                            <span>Descrição</span>
                        </div>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Adicione uma descrição..."
                            className="w-full min-h-[80px] p-3 border border-gray-200 dark:border-slate-700 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                    </div>

                    {/* Additional Sections */}
                    {activeSections.includes('checklist') && (
                        <div className="grid grid-cols-[140px_1fr] items-start gap-4">
                            <div className="flex items-center gap-2 text-gray-500 text-sm font-medium mt-2">
                                <CheckSquare className="h-4 w-4" />
                                <span>Checklist</span>
                            </div>
                            <div className="space-y-2">
                                {subtasks.map(st => (
                                    <div key={st.id} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                                        <input type="checkbox" className="rounded" />
                                        <span className="text-sm">{st.title}</span>
                                        <button
                                            onClick={() => setSubtasks(subtasks.filter(s => s.id !== st.id))}
                                            className="ml-auto text-gray-400 hover:text-red-500"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                                <div className="flex gap-2">
                                    <Input
                                        value={newSubtaskTitle}
                                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                                        placeholder="Novo item..."
                                        className="flex-1 h-9"
                                        onKeyDown={(e) => e.key === 'Enter' && addSubtask()}
                                    />
                                    <Button size="sm" onClick={addSubtask}>Adicionar</Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeSections.includes('attachments') && (
                        <div className="grid grid-cols-[140px_1fr] items-start gap-4">
                            <div className="flex items-center gap-2 text-gray-500 text-sm font-medium mt-2">
                                <Paperclip className="h-4 w-4" />
                                <span>Anexos</span>
                            </div>
                            <div className="space-y-2">
                                {attachments.map(att => (
                                    <div key={att.id} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg">
                                        <span className="text-sm truncate flex-1">{att.name}</span>
                                        <button
                                            onClick={() => setAttachments(attachments.filter(a => a.id !== att.id))}
                                            className="text-gray-400 hover:text-red-500"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileUpload}
                                />
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full"
                                >
                                    <Plus className="h-4 w-4 mr-2" />
                                    Adicionar Arquivo
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* Add Section Button */}
                    <div className="pt-2">
                        <Popover open={showSectionPopover} onOpenChange={setShowSectionPopover}>
                            <PopoverTrigger asChild>
                                <button className="flex items-center gap-2 text-gray-500 hover:text-gray-700 text-sm font-medium transition-colors">
                                    <Plus className="h-4 w-4" />
                                    Adicionar Seção
                                </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-48 p-2" align="start">
                                <div className="space-y-1">
                                    {ADDITIONAL_SECTIONS.filter(s => !activeSections.includes(s.id)).map(section => (
                                        <button
                                            key={section.id}
                                            onClick={() => toggleSection(section.id)}
                                            className="w-full flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-sm"
                                        >
                                            <section.icon className="h-4 w-4 text-gray-500" />
                                            {section.name}
                                        </button>
                                    ))}
                                    {ADDITIONAL_SECTIONS.filter(s => !activeSections.includes(s.id)).length === 0 && (
                                        <p className="text-sm text-gray-400 text-center py-2">Todas as seções adicionadas</p>
                                    )}
                                </div>
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>

                {/* Comment Section */}
                <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-800">
                    <div className="flex gap-3">
                        <Avatar className="h-10 w-10">
                            <AvatarImage src={CURRENT_USER.avatar} />
                            <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                        </Avatar>
                        <textarea
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            placeholder="Adicione um comentário..."
                            className="flex-1 min-h-[60px] p-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gray-50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-gray-500 font-medium">Colaboradores</span>
                        <div className="flex -space-x-2">
                            {assignees.length > 0 ? (
                                assignees.slice(0, 3).map(member => (
                                    <Avatar key={member.id} className="h-8 w-8 border-2 border-white">
                                        <AvatarImage src={member.avatar} />
                                        <AvatarFallback>{member.name[0]}</AvatarFallback>
                                    </Avatar>
                                ))
                            ) : (
                                <Avatar className="h-8 w-8 border-2 border-white">
                                    <AvatarImage src={CURRENT_USER.avatar} />
                                    <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                                </Avatar>
                            )}
                        </div>
                        <button className="w-8 h-8 flex items-center justify-center rounded-full border-2 border-dashed border-gray-300 text-gray-400 hover:border-gray-500 hover:text-gray-600 transition-colors">
                            <Plus className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="outline" onClick={handleClose}>
                            Cancelar
                        </Button>
                        <Button onClick={handleCreate} className="bg-gray-900 hover:bg-gray-800 text-white">
                            Salvar
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
