'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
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
import { TaskSubtaskItem } from './TaskSubtaskItem'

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
    readOnly?: boolean
}

export function TaskModal({ task, isOpen, onClose, onUpdate, onDelete, readOnly = false }: TaskModalProps) {
    const [currentTask, setCurrentTask] = useState<Task | null>(task)
    const [activeTab, setActiveTab] = useState<'subtasks' | 'comments' | 'activities'>('subtasks')
    const [newComment, setNewComment] = useState('')
    const [isEditingTitle, setIsEditingTitle] = useState(false)
    const [editedTitle, setEditedTitle] = useState('')
    const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
    const [newSubtaskDesc, setNewSubtaskDesc] = useState('')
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
            description: newSubtaskDesc.trim() || undefined,
            completed: false
        }
        handleUpdate('subtasks', [...(currentTask.subtasks || []), newSubtask])
        setNewSubtaskTitle('')
        setNewSubtaskDesc('')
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
            <DialogContent className="sm:max-w-[1100px] w-full max-h-[95vh] overflow-hidden flex flex-col p-0 gap-0 bg-white dark:bg-gray-800 border border-slate-200 dark:border-slate-700 shadow-sm rounded-2xl" showCloseButton={false}>
                <DialogTitle className="sr-only">{currentTask.title}</DialogTitle>
                <DialogDescription className="sr-only">
                    Detalhes e gerenciamento da tarefa: {currentTask.title}
                </DialogDescription>

                {/* Header / Nav */}
                <div className="border-b border-gray-100 dark:border-slate-700 bg-white dark:bg-gray-800 px-8 py-4 flex items-center justify-between sticky top-0 z-50">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-slate-50 dark:bg-slate-700 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 border border-slate-100 dark:border-slate-600">
                            <ImageIcon className="h-4 w-4" />
                        </div>
                        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">{currentTask.project || 'Projeto'}</h1>
                        <span className="px-2 py-0.5 bg-red-50 dark:bg-red-900/30 text-red-500 text-xs font-semibold rounded">
                            {getPriorityLabel(currentTask.priority)}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md uppercase tracking-wide bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400">
                            {getScopeLabel(currentTask.visibilityScope)}
                        </span>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 text-xs font-medium">
                            <Clock className="h-4 w-4" />
                            <span>Atualizado {lastUpdated}</span>
                        </div>
                        <div className="flex items-center -space-x-2">
                            {currentTask.assignees.slice(0, 3).map(u => (
                                <Avatar key={u.id} className="h-8 w-8 border-2 border-white dark:border-gray-800 ring-1 ring-slate-200 dark:ring-slate-700">
                                    <AvatarImage src={u.avatar} />
                                    <AvatarFallback>{u.name[0]}</AvatarFallback>
                                </Avatar>
                            ))}
                        </div>
                        <Popover open={showMemberPopover} onOpenChange={setShowMemberPopover}>
                            <PopoverTrigger asChild>
                                <button className="bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all shadow-sm">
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
                        <div className="mb-10">
                            <div className="flex items-center gap-3">
                                {isEditingTitle && !readOnly ? (
                                    <div className="flex items-center gap-2 flex-1">
                                        <Input
                                            value={editedTitle}
                                            onChange={(e) => setEditedTitle(e.target.value)}
                                            className="text-2xl font-bold tracking-tight border-none shadow-none p-0 h-auto focus-visible:ring-0 bg-transparent text-slate-900 dark:text-white"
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
                                        className={cn(
                                            "text-2xl font-bold tracking-tight text-slate-900 dark:text-white transition-colors",
                                            !readOnly && "cursor-pointer hover:text-primary"
                                        )}
                                        onClick={() => !readOnly && setIsEditingTitle(true)}
                                    >
                                        {currentTask.title || 'Clique para adicionar título'}
                                    </h1>
                                )}
                            </div>
                        </div>

                        {/* Fields Grid */}
                        <div className="space-y-6 mb-10 text-sm">

                            {/* Status */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400">
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span className="font-medium">Status</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Select
                                        value={currentTask.status}
                                        onValueChange={(val) => handleUpdate('status', val as TaskStatus)}
                                        disabled={readOnly}
                                    >
                                        <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                            <div className="flex items-center gap-2 py-0.5 rounded transition-all cursor-pointer">
                                                {getStatusIcon(currentTask.status)}
                                                <span className="font-semibold text-slate-900 dark:text-white">{getStatusLabel(currentTask.status)}</span>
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
                            </div>

                            {/* Due Date */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                    <CalendarIcon className="h-4 w-4" />
                                    <span>Due date</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <button className="text-sm font-semibold text-slate-900 dark:text-white hover:underline transition-all">
                                                {currentTask.dueDate ? format(parseISO(currentTask.dueDate), "MMM dd, yyyy") : 'Selecionar data'}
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
                            </div>

                            {/* Recurrence */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                    <Repeat className="h-4 w-4" />
                                    <span>Recurrence</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Select
                                        value={currentTask.recurrence || 'none'}
                                        onValueChange={(val) => handleUpdate('recurrence', val)}
                                        disabled={readOnly}
                                    >
                                        <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                            <div className="flex items-center gap-2 py-0.5 rounded transition-all cursor-pointer">
                                                <span className="font-semibold text-slate-900 dark:text-white">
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
                            </div>

                            {/* Assignee */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                    <UserIcon className="h-4 w-4" />
                                    <span>Assignee</span>
                                </div>
                                <div className="flex flex-wrap gap-2 items-center">
                                    {currentTask.assignees.map((u, i) => {
                                        const colors = [
                                            'bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400 border-blue-100 dark:border-blue-800',
                                            'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400 border-green-100 dark:border-green-800',
                                            'bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400 border-amber-100 dark:border-amber-800'
                                        ];
                                        return (
                                            <span key={u.id} className={cn("flex items-center gap-1 pl-2 pr-1 py-1 text-[10px] font-medium rounded-md border", colors[i % colors.length])}>
                                                {u.name}
                                                {!readOnly && (
                                                    <button onClick={() => removeMember(u.id)} className="hover:opacity-10 transition-opacity">
                                                        <X className="h-2.5 w-2.5" />
                                                    </button>
                                                )}
                                            </span>
                                        )
                                    })}
                                    {!readOnly && (
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <button className="w-6 h-6 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-600 rounded text-slate-400 hover:border-slate-400 transition-colors">
                                                    <Plus className="h-3 w-3" />
                                                </button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-56 p-2" align="start">
                                                <div className="space-y-1">
                                                    {AVAILABLE_MEMBERS.filter(m => !currentTask.assignees.find(a => a.id === m.id)).map(member => (
                                                        <button
                                                            key={member.id}
                                                            onClick={() => addMember(member)}
                                                            className="w-full flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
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
                                    )}
                                </div>
                            </div>

                            {/* Tags */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                    <Tag className="h-4 w-4" />
                                    <span>Tags</span>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    {(currentTask.tags || []).map(tag => (
                                        <button
                                            key={tag}
                                            onClick={() => !readOnly && toggleLabel(tag)}
                                            className={cn(
                                                "flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-700 rounded-lg text-xs font-medium transition-colors",
                                                !readOnly && "hover:bg-slate-200 dark:hover:bg-slate-600"
                                            )}
                                        >
                                            {tag}
                                            {!readOnly && <X className="h-3 w-3" />}
                                        </button>
                                    ))}
                                    {!readOnly && (
                                        <Popover open={showLabelPopover} onOpenChange={setShowLabelPopover}>
                                            <PopoverTrigger asChild>
                                                <button className="w-6 h-6 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-600 rounded text-slate-400 hover:border-slate-400 transition-colors">
                                                    <Plus className="h-3 w-3" />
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
                                                                    isSelected ? "bg-slate-100 dark:bg-slate-700" : "hover:bg-slate-50 dark:hover:bg-slate-700"
                                                                )}
                                                            >
                                                                <div className={cn("w-4 h-4 rounded", label.color)} />
                                                                <span className="text-sm font-medium flex-1 text-left">{label.name}</span>
                                                                {isSelected && <Check className="h-4 w-4 text-emerald-500" />}
                                                            </button>
                                                        )
                                                    })}
                                                </div>
                                            </PopoverContent>
                                        </Popover>
                                    )}
                                </div>
                            </div>

                            {/* Priority */}
                            <div className="flex items-center">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                    <Flag className="h-4 w-4" />
                                    <span>Priority</span>
                                </div>
                                <div className="flex items-center">
                                    <Select
                                        value={currentTask.priority}
                                        onValueChange={(val) => handleUpdate('priority', val)}
                                        disabled={readOnly}
                                    >
                                        <SelectTrigger className="w-auto h-auto p-0 border-none shadow-none focus:ring-0">
                                            <div className="px-3 py-1 bg-red-50 dark:bg-red-900/30 text-red-500 text-xs font-semibold rounded-lg border border-red-100 dark:border-red-900/50 cursor-pointer">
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
                            </div>

                            {/* Description */}
                            <div className="flex">
                                <div className="w-32 flex items-center gap-2 text-slate-500 dark:text-slate-400 mt-2 font-medium">
                                    <AlignLeft className="h-4 w-4" />
                                    <span>Description</span>
                                </div>
                                <div className="flex-1">
                                    <div className="p-4 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-600 dark:text-slate-300 min-h-[120px] bg-white dark:bg-gray-800">
                                        <textarea
                                            className="w-full h-full bg-transparent border-none focus:ring-0 p-0 text-sm resize-none min-h-[100px]"
                                            value={currentTask.description || ''}
                                            onChange={(e) => handleUpdate('description', e.target.value)}
                                            placeholder="Adicione uma descrição detalhada..."
                                            disabled={readOnly}
                                        />
                                    </div>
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
                            {/* Attachments Section */}
                            <div className="mb-10">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-medium">
                                        <Paperclip className="h-4 w-4" />
                                        <span>Attachment ({currentTask.attachments?.length || 0})</span>
                                    </div>
                                    <button className="text-sm font-medium text-primary hover:underline">Download All</button>
                                </div>
                                <div className="flex flex-wrap gap-4 items-center">
                                    {currentTask.attachments?.map(file => (
                                        <div key={file.id} className="flex items-center gap-3 p-3 border border-slate-200 dark:border-slate-700 rounded-xl w-64 group hover:border-primary transition-colors cursor-pointer bg-white dark:bg-gray-800 relative">
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    removeAttachment(file.id)
                                                }}
                                                className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 p-1 bg-red-100 hover:bg-red-200 text-red-600 rounded-full transition-all shadow-sm z-10"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/40 rounded flex items-center justify-center">
                                                <FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-semibold truncate text-slate-900 dark:text-white">{file.name}</p>
                                                <p className="text-[10px] text-slate-400">{file.size} • <span className="text-primary cursor-pointer hover:underline">Download file</span></p>
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-10 h-10 flex items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-slate-400 hover:border-slate-400 transition-colors"
                                    >
                                        <Plus className="h-5 w-5" />
                                    </button>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        onChange={handleFileUpload}
                                        multiple
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="w-full border-b border-gray-100 dark:border-slate-700 mb-8" />

                        {/* Tabs Switcher - Pill Style */}
                        <div className="flex items-center gap-1 bg-slate-100/50 dark:bg-slate-900/50 p-1 rounded-xl w-fit mb-8">
                            <button
                                onClick={() => setActiveTab('subtasks')}
                                className={cn(
                                    "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
                                    activeTab === 'subtasks'
                                        ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white"
                                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 font-medium"
                                )}
                            >
                                Subtasks
                            </button>
                            <button
                                onClick={() => setActiveTab('comments')}
                                className={cn(
                                    "px-5 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-1.5",
                                    activeTab === 'comments'
                                        ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white"
                                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 font-medium"
                                )}
                            >
                                Comments
                                <span className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-800 text-[10px] rounded-full">
                                    {currentTask.comments?.length || 0}
                                </span>
                            </button>
                            <button
                                onClick={() => setActiveTab('activities')}
                                className={cn(
                                    "px-5 py-2 text-sm font-semibold rounded-lg transition-all",
                                    activeTab === 'activities'
                                        ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white"
                                        : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300 font-medium"
                                )}
                            >
                                Activities
                            </button>
                        </div>

                        {/* Tab Content */}
                        <div className="pb-10">
                            {activeTab === 'subtasks' && (
                                <>
                                    <div className="flex items-center justify-between mb-6">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{currentTask.title || 'Checklist'}</h2>
                                        <div className="flex items-center gap-4 w-1/3 justify-end">
                                            <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden max-w-[120px]">
                                                <div
                                                    className="h-full bg-emerald-500 transition-all duration-700 ease-out"
                                                    style={{ width: `${progress}%` }}
                                                />
                                            </div>
                                            <span className="text-[10px] font-medium text-slate-500 whitespace-nowrap">Progress : {progress}%</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4">
                                        {currentTask.subtasks?.map((sub) => (
                                            <TaskSubtaskItem
                                                key={sub.id}
                                                subtask={sub}
                                                onToggle={toggleSubtask}
                                                onDelete={removeSubtask}
                                            />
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
                                        <div className="mt-6 p-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Título da Tarefa</label>
                                                <Input
                                                    value={newSubtaskTitle}
                                                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                                                    placeholder="O que precisa ser feito?"
                                                    className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 h-11"
                                                    autoFocus
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Nota / Descrição (Opcional)</label>
                                                <Textarea
                                                    value={newSubtaskDesc}
                                                    onChange={(e) => setNewSubtaskDesc(e.target.value)}
                                                    placeholder="Adicione detalhes extras..."
                                                    className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 min-h-[80px] resize-none"
                                                />
                                            </div>
                                            <div className="flex items-center justify-end gap-2 pt-2">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        setNewSubtaskTitle('')
                                                        setNewSubtaskDesc('')
                                                        setIsAddingSubtask(false)
                                                    }}
                                                    className="font-bold text-xs uppercase"
                                                >
                                                    Cancelar
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    onClick={addSubtask}
                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase px-6"
                                                >
                                                    <Check className="h-4 w-4 mr-1" />
                                                    Salvar Item
                                                </Button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={() => setIsAddingSubtask(true)}
                                            className="mt-6 pl-14 opacity-60 hover:opacity-100 transition-opacity cursor-pointer flex items-center gap-2 text-base font-bold text-gray-500 dark:text-gray-400"
                                        >
                                            <Plus className="h-6 w-6" />
                                            <span>Adicionar novo item</span>
                                        </button>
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

            </DialogContent >
        </Dialog >
    )
}
