'use client'

import { useState, useEffect } from 'react'
import { Task, TaskScope } from './types'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ArrowUpRight, Save } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TaskQuickModalProps {
    task: Task | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSave: (taskId: string | number, updates: { title?: string; description?: string }) => void
    onPromoteToKanban: (task: Task) => void
}

export function TaskQuickModal({
    task,
    open,
    onOpenChange,
    onSave,
    onPromoteToKanban
}: TaskQuickModalProps) {
    const [title, setTitle] = useState('')
    const [notes, setNotes] = useState('')
    const [hasChanges, setHasChanges] = useState(false)

    // Sync state when task changes
    useEffect(() => {
        if (task) {
            setTitle(task.title || '')
            setNotes(task.description || '')
            setHasChanges(false)
        }
    }, [task])

    const handleTitleChange = (value: string) => {
        setTitle(value)
        setHasChanges(true)
    }

    const handleNotesChange = (value: string) => {
        setNotes(value)
        setHasChanges(true)
    }

    const handleSave = () => {
        if (task && hasChanges) {
            onSave(task.id, {
                title: title.trim() || task.title,
                description: notes.trim()
            })
            setHasChanges(false)
        }
        onOpenChange(false)
    }

    const handlePromote = () => {
        if (task) {
            // Save any pending changes first
            if (hasChanges) {
                onSave(task.id, {
                    title: title.trim() || task.title,
                    description: notes.trim()
                })
            }
            onPromoteToKanban(task)
            onOpenChange(false)
        }
    }

    const handleClose = () => {
        // Auto-save on close if there are changes
        if (task && hasChanges) {
            onSave(task.id, {
                title: title.trim() || task.title,
                description: notes.trim()
            })
        }
        onOpenChange(false)
    }

    const getScopeLabel = (scope?: TaskScope) => {
        switch (scope) {
            case 'general': return 'Geral'
            case 'team': return 'Equipe'
            case 'personal': return 'Individual'
            default: return 'Geral'
        }
    }

    if (!task) return null

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="max-w-[500px] flex flex-col gap-6 p-8">
                <DialogHeader className="sr-only">
                    <DialogTitle>Detalhes da Tarefa</DialogTitle>
                    <DialogDescription>Edite os detalhes da tarefa ou promova para o Kanban</DialogDescription>
                </DialogHeader>

                {/* Editable Title */}
                <div>
                    <input
                        type="text"
                        value={title}
                        onChange={(e) => handleTitleChange(e.target.value)}
                        placeholder="Título da tarefa"
                        className="w-full text-xl font-medium bg-transparent border-none outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                        autoFocus
                    />
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Visibilidade</span>
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {getScopeLabel(task.visibilityScope)}
                    </span>
                </div>

                {/* Quick Notes */}
                <div className="flex-1">
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 block">
                        Notas Rápidas
                    </label>
                    <Textarea
                        value={notes}
                        onChange={(e) => handleNotesChange(e.target.value)}
                        placeholder="Escreva notas, cole links ou telefones..."
                        className="min-h-[150px] resize-none border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:ring-1 focus:ring-primary/20 text-sm"
                    />
                </div>

                {/* Footer with Actions */}
                <div className="flex flex-col gap-4 mt-2">
                    <Button
                        onClick={handlePromote}
                        variant="outline"
                        className="w-full justify-center gap-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-500 hover:text-primary hover:border-primary hover:bg-primary/5 h-12"
                    >
                        <ArrowUpRight className="w-4 h-4" />
                        Promover para Kanban
                    </Button>

                    <div className="flex justify-between items-center pt-4 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[10px] text-slate-400">
                            {hasChanges ? 'Alterações não salvas' : 'Tudo salvo'}
                        </span>
                        <div className="flex gap-2">
                            <Button
                                onClick={handleClose}
                                variant="ghost"
                                size="sm"
                            >
                                Fechar
                            </Button>
                            {hasChanges && (
                                <Button
                                    onClick={handleSave}
                                    size="sm"
                                    className="gap-2 bg-primary text-white"
                                >
                                    <Save className="w-3.5 h-3.5" />
                                    Salvar
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
