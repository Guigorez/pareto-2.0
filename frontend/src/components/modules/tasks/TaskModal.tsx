'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import {
    Clock,
    MoreHorizontal,
    X,
    Plus,
    ImageIcon,
    CheckCircle2,
    Loader2,
    Calendar as CalendarIcon,
    User as UserIcon,
    Tag,
    ChevronDown,
    Flag,
    AlignLeft,
    Paperclip,
    FileText,
    Layout,
    MessageSquare,
    GripVertical,
    CheckSquare,
    Download,
    Pencil,
    Trash2,
    Check,
    RotateCw,
    Circle,
    Repeat,
    Copy,
    Link
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator
} from "@/components/ui/dropdown-menu"
import { Task, CURRENT_USER, Subtask, Attachment, User, Comment, TaskStatus, TaskScope } from './types'
import { format, parseISO, formatDistanceToNow } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { cn } from "@/lib/utils"

// Labels disponíveis
const AVAILABLE_LABELS = [
    { id: 'design', name: 'Design', color: 'bg-purple-500' },
    { id: 'dev', name: 'Desenvolvimento', color: 'bg-blue-500' },
    { id: 'bug', name: 'Bug', color: 'bg-red-500' },
    { id: 'feature', name: 'Feature', color: 'bg-green-500' },
    { id: 'urgent', name: 'Urgente', color: 'bg-orange-500' },
    { id: 'docs', name: 'Documentação', color: 'bg-teal-500' },
]

// Membros disponíveis para adicionar
const AVAILABLE_MEMBERS: User[] = [
    CURRENT_USER,
    { id: '2', name: 'João Silva', avatar: 'https://i.pravatar.cc/150?u=2' },
    { id: '3', name: 'Maria Santos', avatar: 'https://i.pravatar.cc/150?u=3' },
    { id: '4', name: 'Pedro Costa', avatar: 'https://i.pravatar.cc/150?u=4' },
]

interface TaskModalProps {
    task: Task | null
    isOpen: boolean
    onClose: () => void
    onUpdate?: (updatedTask: Task) => void
    onDelete?: (taskId: string) => void
}

export function TaskModal({ task, isOpen, onClose, onUpdate, onDelete }: TaskModalProps) {
    const [currentTask, setCurrentTask] = useState<Task | null>(task)
    const [activeTab, setActiveTab] = useState<'subtasks' | 'comments' | 'activities'>('subtasks')
    const [newComment, setNewComment] = useState('')
    const [isEditingTitle, setIsEditingTitle] = useState(false)
    const [editedTitle, setEditedTitle] = useState('')
    const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
    const [isAddingSubtask, setIsAddingSubtask] = useState(false)
    const [showMemberPopover, setShowMemberPopover] = useState(false)
    const [showLabelPopover, setShowLabelPopover] = useState(false)
    const [showPriorityPopover, setShowPriorityPopover] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        setCurrentTask(task)
        if (task) {
            setEditedTitle(task.title)
        }
    }, [task])

    const progress = useMemo(() => {
        if (!currentTask?.subtasks?.length) return 0;
        const completed = currentTask.subtasks.filter(s => s.completed).length;
        return Math.round((completed / currentTask.subtasks.length) * 100);
    }, [currentTask?.subtasks]);

    if (!currentTask) return null

    const handleUpdate = (field: keyof Task, value: any) => {
        const updated = { ...currentTask, [field]: value }
        setCurrentTask(updated)
        onUpdate?.(updated)
    }

    const handleSaveTitle = () => {
        if (editedTitle.trim()) {
            handleUpdate('title', editedTitle.trim())
        }
        setIsEditingTitle(false)
    }

    const toggleSubtask = (subtaskId: string) => {
        const updatedSubtasks = currentTask.subtasks?.map(s =>
            s.id === subtaskId ? { ...s, completed: !s.completed } : s
        );
        handleUpdate('subtasks', updatedSubtasks);
    }

    const addSubtask = () => {
        if (!newSubtaskTitle.trim()) return
        const newSubtask: Subtask = {
            id: `subtask_${Date.now()}`,
            title: newSubtaskTitle.trim(),
            completed: false
        }
        handleUpdate('subtasks', [...(currentTask.subtasks || []), newSubtask])
        setNewSubtaskTitle('')
        setIsAddingSubtask(false)
    }

    const removeSubtask = (subtaskId: string) => {
        handleUpdate('subtasks', currentTask.subtasks?.filter(s => s.id !== subtaskId))
    }

    const addMember = (member: User) => {
        if (!currentTask.assignees.find(a => a.id === member.id)) {
            handleUpdate('assignees', [...currentTask.assignees, member])
        }
        setShowMemberPopover(false)
    }

    const removeMember = (memberId: string) => {
        handleUpdate('assignees', currentTask.assignees.filter(a => a.id !== memberId))
    }

    const toggleLabel = (labelName: string) => {
        const tags = currentTask.tags || []
        if (tags.includes(labelName)) {
            handleUpdate('tags', tags.filter(t => t !== labelName))
        } else {
            handleUpdate('tags', [...tags, labelName])
        }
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

        handleUpdate('attachments', [...(currentTask.attachments || []), ...newAttachments])
    }

    const removeAttachment = (attachmentId: string) => {
        handleUpdate('attachments', currentTask.attachments?.filter(a => a.id !== attachmentId))
    }

    const addComment = () => {
        if (!newComment.trim()) return
        const comment: Comment = {
            id: `comment_${Date.now()}`,
            userId: CURRENT_USER.id,
            text: newComment.trim(),
            createdAt: new Date().toISOString()
        }
        handleUpdate('comments', [...(currentTask.comments || []), comment])
        setNewComment('')
    }

    const getPriorityStyles = (p: string) => {
        switch (p) {
            case 'urgent': return "bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300";
            case 'high': return "bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-300";
            case 'medium': return "bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300";
            default: return "bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-gray-400";
        }
    }

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'todo': return <Circle className="h-5 w-5 text-slate-400" />
            case 'in_progress': return <Loader2 className="h-5 w-5 text-blue-500" />
            case 'review': return <RotateCw className="h-5 w-5 text-orange-500" />
            case 'done': return <CheckCircle2 className="h-5 w-5 text-green-500" />
            default: return <Circle className="h-5 w-5" />
        }
    }

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'todo': return 'A Fazer'
            case 'in_progress': return 'Em Progresso'
            case 'review': return 'Em Revisão'
            case 'done': return 'Concluído'
            default: return status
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

    // Timestamp formatado
    const lastUpdated = currentTask.dueDate
        ? formatDistanceToNow(new Date(currentTask.dueDate), { addSuffix: true, locale: ptBR })
        : 'Agora'

    const getScopeLabel = (scope?: TaskScope) => {
        switch (scope) {
            case 'general': return 'Geral'
            case 'team': return 'Equipe'
            case 'personal': return 'Individual'
            default: return 'Geral'
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[1100px] w-full max-h-[95vh] overflow-hidden flex flex-col p-0 gap-0 bg-white dark:bg-slate-900 border-none shadow-2xl rounded-2xl" showCloseButton={false}>
                <DialogTitle className="sr-only">{currentTask.title}</DialogTitle>

                {/* Header / Nav */}
                <div className="border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-3 flex items-center justify-between sticky top-0 z-50">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-gray-100 dark:bg-slate-800 rounded-lg flex items-center justify-center text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-slate-700">
                            <ImageIcon className="h-4 w-4" />
                        </div>
                        <h1 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">{currentTask.project || 'Projeto'}</h1>
                        <span className={cn("px-2.5 py-0.5 text-xs font-semibold rounded-md uppercase tracking-wide ml-2", getPriorityStyles(currentTask.priority))}>
                            {getPriorityLabel(currentTask.priority)}
                        </span>
                        <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-md uppercase tracking-wide bg-slate-100 text-slate-600 ml-2">
                            {getScopeLabel(currentTask.visibilityScope)}
                        </span>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400 text-sm">
                            <Clock className="h-4 w-4" />
                            <span>Atualizado {lastUpdated}</span>
                        </div>
                        <div className="flex items-center -space-x-2">
                            {currentTask.assignees.slice(0, 3).map(u => (
                                <Avatar key={u.id} className="h-8 w-8 border-2 border-white dark:border-slate-900 ring-1 ring-gray-200 dark:ring-gray-700">
                                    <AvatarImage src={u.avatar} />
                                    <AvatarFallback>{u.name[0]}</AvatarFallback>
                                </Avatar>
                            ))}
                            {currentTask.assignees.length === 0 && (
                                <Avatar className="h-8 w-8 border-2 border-white dark:border-slate-900 ring-1 ring-gray-200 dark:ring-gray-700">
                                    <AvatarImage src={CURRENT_USER.avatar} />
                                    <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                                </Avatar>
                            )}
                        </div>
                        <Popover open={showMemberPopover} onOpenChange={setShowMemberPopover}>
                            <PopoverTrigger asChild>
                                <button className="bg-[#111827] hover:bg-[#374151] text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 transition-colors shadow-sm dark:bg-white dark:text-slate-900 dark:hover:bg-gray-100">
                                    <Plus className="h-4 w-4" />
                                    Novo membro
                                </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-56 p-2" align="end">
                                <div className="space-y-1">
                                    {AVAILABLE_MEMBERS.filter(m => !currentTask.assignees.find(a => a.id === m.id)).map(member => (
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
                                    {AVAILABLE_MEMBERS.filter(m => !currentTask.assignees.find(a => a.id === m.id)).length === 0 && (
                                        <p className="text-sm text-gray-400 text-center py-2">Todos os membros já foram adicionados</p>
                                    )}
                                </div>
                            </PopoverContent>
                        </Popover>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-gray-200 dark:hover:border-slate-700 outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500">
                                    <MoreHorizontal className="h-5 w-5" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onClick={() => {
                                    navigator.clipboard.writeText(window.location.href)
                                    // Toast here would be nice
                                }}>
                                    <Copy className="h-4 w-4 mr-2" />
                                    Copiar Link
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/10" onClick={() => {
                                    // Handle delete
                                }}>
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Excluir Tarefa
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <button onClick={onClose} className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-gray-200 dark:hover:border-slate-700">
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                </div>

                {/* Main Content */}
                <div className="flex-1 overflow-y-auto scrollbar-thin">
                    <div className="w-full px-8 lg:px-12 py-8 lg:py-12">

                        {/* Title Section - Editable */}
                        <div className="flex flex-col gap-6 mb-10">
                            <div className="flex items-center gap-3 group">
                                {isEditingTitle ? (
                                    <div className="flex items-center gap-2 flex-1">
                                        <Input
                                            value={editedTitle}
                                            onChange={(e) => setEditedTitle(e.target.value)}
                                            className="text-4xl font-bold border-none shadow-none p-0 h-auto focus-visible:ring-0 bg-transparent"
                                            autoFocus
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleSaveTitle()
                                                if (e.key === 'Escape') {
                                                    setEditedTitle(currentTask.title)
                                                    setIsEditingTitle(false)
                                                }
                                            }}
                                            onBlur={handleSaveTitle}
                                        />
                                    </div>
                                ) : (
                                    <h1
                                        className="text-4xl font-bold text-gray-900 dark:text-white leading-tight cursor-pointer hover:text-blue-600 transition-colors"
                                        onClick={() => setIsEditingTitle(true)}
                                    >
                                        {currentTask.title || 'Clique para adicionar título'}
                                    </h1>
                                )}
                                {!isEditingTitle && (
                                    <button
                                        onClick={() => setIsEditingTitle(true)}
                                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-gray-100 dark:hover:bg-slate-800 rounded transition-all"
                                    >
                                        <Pencil className="h-4 w-4 text-gray-400" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Fields Grid */}
                        <div className="grid grid-cols-[160px_1fr] gap-y-8 items-start mb-16 text-sm">

                            {/* Status */}
                            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                                <CheckCircle2 className="h-5 w-5" />
                                <span>Status</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Select
                                    value={currentTask.status}
                                    onValueChange={(val) => handleUpdate('status', val as TaskStatus)}
                                >
                                    <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-transparent hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-200 dark:hover:border-slate-700 transition-all cursor-pointer">
                                            {getStatusIcon(currentTask.status)}
                                            <span className="font-medium text-gray-900 dark:text-gray-100">{getStatusLabel(currentTask.status)}</span>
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

                            {/* Due Date - with Calendar Picker */}
                            <div className="flex items-center gap-3 text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                                <CalendarIcon className="h-5 w-5" />
                                <span>Data de Entrega</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <button className="px-3 py-1.5 font-bold text-lg text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-lg transition-colors">
                                            {currentTask.dueDate ? format(parseISO(currentTask.dueDate), "dd 'de' MMMM, yyyy", { locale: ptBR }) : 'Selecionar data'}
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={currentTask.dueDate ? parseISO(currentTask.dueDate) : undefined}
                                            onSelect={(date) => date && handleUpdate('dueDate', date.toISOString())}
                                            locale={ptBR}
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {/* Recurrence */}
                            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                                <Repeat className="h-5 w-5" />
                                <span>Recorrência</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Select
                                    value={currentTask.recurrence || 'none'}
                                    onValueChange={(val) => handleUpdate('recurrence', val)}
                                >
                                    <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-transparent hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-200 dark:hover:border-slate-700 transition-all cursor-pointer">
                                            <span className="font-medium text-gray-900 dark:text-gray-100">
                                                {{
                                                    'none': 'Não se repete',
                                                    'daily': 'Diariamente',
                                                    'weekly': 'Semanalmente',
                                                    'monthly': 'Mensalmente',
                                                    'yearly': 'Anualmente'
                                                }[currentTask.recurrence || 'none']}
                                            </span>
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                        <SelectItem value="none">Não se repete</SelectItem>
                                        <SelectItem value="daily">Diariamente</SelectItem>
                                        <SelectItem value="weekly">Semanalmente</SelectItem>
                                        <SelectItem value="monthly">Mensalmente</SelectItem>
                                        <SelectItem value="yearly">Anualmente</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Assignee - with Add/Remove */}
                            <div className="flex items-center gap-3 text-gray-500 dark:text-gray-400 mt-2 font-medium">
                                <UserIcon className="h-5 w-5" />
                                <span>Responsáveis</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                {currentTask.assignees.map((u, i) => {
                                    const colors = [
                                        'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-200',
                                        'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-300',
                                        'bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300'
                                    ];
                                    return (
                                        <div key={u.id} className={cn("flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium cursor-pointer hover:opacity-80 transition-opacity", colors[i % colors.length])}>
                                            <Avatar className="h-5 w-5">
                                                <AvatarImage src={u.avatar} />
                                                <AvatarFallback>{u.name[0]}</AvatarFallback>
                                            </Avatar>
                                            {u.name}
                                            <button
                                                onClick={() => removeMember(u.id)}
                                                className="hover:bg-black/10 rounded-full p-0.5 ml-1"
                                            >
                                                <X className="h-3.5 w-3.5 opacity-60 hover:opacity-100" />
                                            </button>
                                        </div>
                                    )
                                })}
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <button className="w-8 h-8 flex items-center justify-center rounded-lg border border-dashed border-gray-300 dark:border-slate-600 text-gray-400 hover:border-gray-900 dark:hover:border-white hover:text-gray-900 dark:hover:text-white transition-colors">
                                            <Plus className="h-5 w-5" />
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-56 p-2" align="start">
                                        <div className="space-y-1">
                                            {AVAILABLE_MEMBERS.filter(m => !currentTask.assignees.find(a => a.id === m.id)).map(member => (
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
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {/* Tags - with Multi-select */}
                            <div className="flex items-center gap-3 text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                                <Tag className="h-5 w-5" />
                                <span>Etiquetas</span>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                {(currentTask.tags || []).map(tag => {
                                    const label = AVAILABLE_LABELS.find(l => l.name === tag)
                                    return (
                                        <div
                                            key={tag}
                                            className={cn(
                                                "flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-white",
                                                label?.color || 'bg-gray-500'
                                            )}
                                        >
                                            {tag}
                                            <button onClick={() => toggleLabel(tag)} className="hover:bg-white/20 rounded-full p-0.5">
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>
                                    )
                                })}
                                <Popover open={showLabelPopover} onOpenChange={setShowLabelPopover}>
                                    <PopoverTrigger asChild>
                                        <button className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors">
                                            <Plus className="h-4 w-4" />
                                            Adicionar
                                        </button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-56 p-2" align="start">
                                        <div className="space-y-1">
                                            {AVAILABLE_LABELS.map(label => {
                                                const isSelected = (currentTask.tags || []).includes(label.name)
                                                return (
                                                    <button
                                                        key={label.id}
                                                        onClick={() => toggleLabel(label.name)}
                                                        className={cn(
                                                            "w-full flex items-center gap-3 p-2 rounded-lg transition-colors",
                                                            isSelected ? "bg-gray-100 dark:bg-slate-800" : "hover:bg-gray-50 dark:hover:bg-slate-800"
                                                        )}
                                                    >
                                                        <div className={cn("w-4 h-4 rounded", label.color)} />
                                                        <span className="text-sm font-medium flex-1 text-left">{label.name}</span>
                                                        {isSelected && <Check className="h-4 w-4 text-green-500" />}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {/* Priority - with Selector */}
                            <div className="flex items-center gap-3 text-gray-500 dark:text-gray-400 mt-1.5 font-medium">
                                <Flag className="h-5 w-5" />
                                <span>Prioridade</span>
                            </div>
                            <div className="flex items-center">
                                <Select
                                    value={currentTask.priority}
                                    onValueChange={(val) => handleUpdate('priority', val)}
                                >
                                    <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                        <div className={cn(
                                            "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold cursor-pointer",
                                            getPriorityStyles(currentTask.priority)
                                        )}>
                                            <Flag className="h-4 w-4 fill-current" />
                                            {getPriorityLabel(currentTask.priority)}
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent position="popper" sideOffset={5} align="start" className="w-[var(--radix-select-trigger-width)]">
                                        <SelectItem value="low">Baixa</SelectItem>
                                        <SelectItem value="medium">Média</SelectItem>
                                        <SelectItem value="high">Alta</SelectItem>
                                        <SelectItem value="urgent">Urgente</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* Description */}
                            <div className="flex items-start gap-3 text-gray-500 dark:text-gray-400 mt-4 font-medium">
                                <AlignLeft className="h-5 w-5" />
                                <span>Descrição</span>
                            </div>
                            <div className="w-full">
                                <div className="w-full p-6 border border-gray-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100 shadow-sm min-h-[150px]">
                                    <textarea
                                        className="w-full h-full bg-transparent border-none focus:ring-0 p-0 text-base resize-none min-h-[120px]"
                                        value={currentTask.description || ''}
                                        onChange={(e) => handleUpdate('description', e.target.value)}
                                        placeholder="Adicione uma descrição detalhada..."
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Attachments Section */}
                        <div className="mb-20">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 text-lg font-bold">
                                    <Paperclip className="h-6 w-6" />
                                    <span>Anexos ({currentTask.attachments?.length || 0})</span>
                                </div>
                                {(currentTask.attachments?.length || 0) > 0 && (
                                    <button className="text-sm text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 font-bold underline">
                                        Baixar Todos
                                    </button>
                                )}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {currentTask.attachments?.map((file) => (
                                    <div key={file.id} className="group flex items-center gap-4 p-4 border border-gray-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 hover:shadow-xl hover:border-gray-300 dark:hover:border-slate-500 transition-all cursor-pointer relative">
                                        <button
                                            onClick={() => removeAttachment(file.id)}
                                            className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 bg-red-100 hover:bg-red-200 text-red-600 rounded-full transition-all"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                        <div className={cn(
                                            "w-12 h-12 rounded-xl flex items-center justify-center",
                                            file.type === 'image' ? "bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400" : "bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400"
                                        )}>
                                            {file.type === 'image' ? <Layout className="h-6 w-6" /> : <FileText className="h-6 w-6" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{file.name}</p>
                                            <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                                <span className="hover:text-blue-500 underline flex items-center gap-0.5">
                                                    Baixar <Download className="h-3 w-3" />
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileUpload}
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    className="h-[82px] flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-700 hover:border-gray-400 dark:hover:border-slate-500 text-gray-400 transition-all gap-1 group"
                                >
                                    <Plus className="h-6 w-6 group-hover:scale-110 transition-transform" />
                                    <span className="text-xs font-medium">Adicionar Arquivo</span>
                                </button>
                            </div>
                        </div>

                        {/* Tabs */}
                        <div className="border-b border-gray-200 dark:border-slate-700 mb-10">
                            <div className="flex items-center gap-10">
                                <button
                                    onClick={() => setActiveTab('subtasks')}
                                    className={cn(
                                        "pb-4 border-b-2 font-bold text-base transition-all",
                                        activeTab === 'subtasks'
                                            ? "border-gray-900 dark:border-white text-gray-900 dark:text-white"
                                            : "border-transparent text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-white"
                                    )}
                                >
                                    Checklist
                                </button>
                                <button
                                    onClick={() => setActiveTab('comments')}
                                    className={cn(
                                        "pb-4 border-b-2 border-transparent font-bold text-base flex items-center gap-2 transition-all",
                                        activeTab === 'comments'
                                            ? "border-gray-900 dark:border-white text-gray-900 dark:text-white"
                                            : "border-transparent text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-white"
                                    )}
                                >
                                    Comentários
                                    <span className="text-sm font-medium bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-gray-200 dark:border-slate-700 ml-1">
                                        {currentTask.comments?.length || 0}
                                    </span>
                                </button>
                                <button
                                    onClick={() => setActiveTab('activities')}
                                    className={cn(
                                        "pb-4 border-b-2 border-transparent font-bold text-base transition-all",
                                        activeTab === 'activities'
                                            ? "border-gray-900 dark:border-white text-gray-900 dark:text-white"
                                            : "border-transparent text-gray-400 dark:text-gray-500 hover:text-gray-900 dark:hover:text-white"
                                    )}
                                >
                                    Atividades
                                </button>
                            </div>
                        </div>

                        {/* Tab Content */}
                        <div className="pb-10">
                            {activeTab === 'subtasks' && (
                                <>
                                    <div className="flex items-center justify-between mb-8">
                                        <h3 className="text-xl font-bold text-gray-900 dark:text-white">Checklist & Progresso</h3>
                                        <div className="flex items-center gap-6 w-80">
                                            <div className="flex items-center gap-3 flex-1">
                                                <div className="flex-1 h-2 bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                                    <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }}></div>
                                                </div>
                                                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{progress}%</span>
                                            </div>
                                            <span className="text-xs font-medium text-gray-400 dark:text-gray-500 whitespace-nowrap">Progresso</span>
                                        </div>
                                    </div>
                                    <div className="space-y-4">
                                        {currentTask.subtasks?.map((sub) => (
                                            <div key={sub.id} className="group flex items-start gap-4 p-5 border border-gray-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 hover:shadow-lg hover:border-gray-300 transition-all">
                                                <div className="mt-1 text-gray-300 dark:text-gray-600 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <GripVertical className="h-5 w-5" />
                                                </div>
                                                <div className="pt-1">
                                                    <input
                                                        className="w-6 h-6 rounded-lg border-gray-300 text-blue-600 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-600 transition-all cursor-pointer"
                                                        type="checkbox"
                                                        checked={sub.completed}
                                                        onChange={() => toggleSubtask(sub.id)}
                                                    />
                                                </div>
                                                <div className="flex-1">
                                                    <p className={cn(
                                                        "text-base font-bold transition-all",
                                                        sub.completed ? "text-gray-400 line-through" : "text-gray-900 dark:text-white"
                                                    )}>
                                                        {sub.title}
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={() => removeSubtask(sub.id)}
                                                    className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-100 text-red-500 rounded-lg transition-all"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        ))}
                                        {(!currentTask.subtasks || currentTask.subtasks.length === 0) && !isAddingSubtask && (
                                            <div className="text-center py-12 bg-gray-50 dark:bg-slate-800/20 rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-800">
                                                <p className="text-sm text-gray-400">Nenhum item na checklist ainda.</p>
                                                <button
                                                    onClick={() => setIsAddingSubtask(true)}
                                                    className="mt-4 text-blue-500 font-bold hover:underline flex items-center gap-1 mx-auto"
                                                >
                                                    <Plus className="h-4 w-4" /> Adicionar primeiro item
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {/* Add Subtask Form */}
                                    {isAddingSubtask ? (
                                        <div className="mt-6 flex items-center gap-3 p-4 bg-gray-50 dark:bg-slate-800/50 rounded-xl">
                                            <Input
                                                value={newSubtaskTitle}
                                                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                                                placeholder="Nome do item..."
                                                className="flex-1"
                                                autoFocus
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') addSubtask()
                                                    if (e.key === 'Escape') {
                                                        setNewSubtaskTitle('')
                                                        setIsAddingSubtask(false)
                                                    }
                                                }}
                                            />
                                            <Button size="sm" onClick={addSubtask}>
                                                <Check className="h-4 w-4 mr-1" />
                                                Adicionar
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={() => {
                                                setNewSubtaskTitle('')
                                                setIsAddingSubtask(false)
                                            }}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    ) : (
                                        currentTask.subtasks && currentTask.subtasks.length > 0 && (
                                            <button
                                                onClick={() => setIsAddingSubtask(true)}
                                                className="mt-6 pl-14 opacity-60 hover:opacity-100 transition-opacity cursor-pointer flex items-center gap-2 text-base font-bold text-gray-500 dark:text-gray-400"
                                            >
                                                <Plus className="h-6 w-6" />
                                                <span>Adicionar novo item</span>
                                            </button>
                                        )
                                    )}
                                </>
                            )}
                            {activeTab === 'comments' && (
                                <div className="space-y-6">
                                    {/* Comments List */}
                                    {currentTask.comments?.map(comment => {
                                        const user = AVAILABLE_MEMBERS.find(u => u.id === comment.userId) || CURRENT_USER
                                        return (
                                            <div key={comment.id} className="flex gap-5 p-4 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <Avatar className="h-12 w-12 ring-2 ring-white dark:ring-slate-900">
                                                    <AvatarImage src={user.avatar} />
                                                    <AvatarFallback>{user.name[0]}</AvatarFallback>
                                                </Avatar>
                                                <div className="flex-1 space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-base font-bold text-gray-900 dark:text-gray-100">
                                                            {user.name}
                                                        </span>
                                                        <span className="text-xs text-gray-400 font-medium">
                                                            {comment.createdAt ? format(parseISO(comment.createdAt), "d 'de' MMM, HH:mm", { locale: ptBR }) : ''}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-100 dark:border-slate-700 shadow-sm">
                                                        {comment.text}
                                                    </p>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    {(!currentTask.comments || currentTask.comments.length === 0) && (
                                        <div className="text-center text-gray-400 py-16 italic text-base">
                                            Nenhum comentário ainda. Seja o primeiro a comentar!
                                        </div>
                                    )}

                                    {/* Add Comment */}
                                    <div className="flex gap-5 pt-8 border-t border-gray-100 dark:border-slate-800 mt-8">
                                        <Avatar className="h-12 w-12 ring-2 ring-white dark:ring-slate-900">
                                            <AvatarImage src={CURRENT_USER.avatar} />
                                            <AvatarFallback>{CURRENT_USER.name[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="flex-1 gap-4 flex flex-col">
                                            <textarea
                                                className="w-full bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 rounded-2xl px-6 py-4 text-base text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none h-32"
                                                placeholder="Escreva seu comentário aqui..."
                                                value={newComment}
                                                onChange={(e) => setNewComment(e.target.value)}
                                            />
                                            <Button
                                                size="lg"
                                                className="w-fit self-end font-bold px-8 shadow-lg shadow-blue-500/20"
                                                onClick={addComment}
                                            >
                                                Publicar Comentário
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            )}
                            {activeTab === 'activities' && (
                                <div className="text-center py-20 text-gray-400 italic text-base">
                                    O histórico de atividades está sendo rastreado.
                                </div>
                            )}
                        </div>
                    </div>
                </div>

            </DialogContent>
        </Dialog>
    )
}
