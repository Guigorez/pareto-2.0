'use client'

import { useState } from 'react'
import { AlertTriangle, Trash2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogCancel,
    AlertDialogTrigger,
    AlertDialogTitle,
    AlertDialogDescription,
} from '@/components/ui/alert-dialog'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from '@/lib/utils'

interface ParetoDeleteProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onConfirm: () => void | Promise<void>
    itemName?: string
    title?: string
    description?: string | React.ReactNode
    severity?: 'low' | 'medium' | 'critical'
    requireInput?: boolean
    isLoading?: boolean
    trigger?: React.ReactNode // For severity="low" (Popover)
}

export function ParetoDelete({
    open,
    onOpenChange,
    onConfirm,
    itemName = 'este item',
    title = 'Confirmar Exclusão',
    description,
    severity = 'medium',
    requireInput = false,
    isLoading = false,
    trigger
}: ParetoDeleteProps) {
    const [inputValue, setInputValue] = useState('')
    
    // For critical severity, the user must type the item name or 'confirmar'
    const verificationText = itemName !== 'este item' ? itemName : 'confirmar'
    const canConfirm = requireInput && severity === 'critical' 
        ? inputValue.trim() === verificationText 
        : true

    const handleConfirm = async () => {
        if (!canConfirm) return
        await onConfirm()
        setInputValue('') // Reset on success
        onOpenChange(false) // Close the dialog!
    }

    const handleOpenChange = (newOpen: boolean) => {
        if (!newOpen) {
            setInputValue('')
        }
        onOpenChange(newOpen)
    }

    const handleCancel = () => {
        handleOpenChange(false)
    }

    if (severity === 'low') {
        return (
            <Popover open={open} onOpenChange={handleOpenChange}>
                {trigger && <PopoverTrigger asChild>{trigger}</PopoverTrigger>}
                <PopoverContent 
                    align="end" 
                    className="w-56 p-1 bg-white dark:bg-[#000000] border-slate-200 dark:border-white/[0.12] rounded-xl shadow-xl z-[100]"
                >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-white/5 mb-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-[#ededed]">{title}</p>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <button 
                            onClick={handleConfirm}
                            disabled={isLoading}
                            className="text-left px-3 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-md transition-colors font-medium flex items-center"
                        >
                            {isLoading ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : null}
                            Excluir {itemName}
                        </button>
                        <button 
                            onClick={handleCancel}
                            disabled={isLoading}
                            className="text-left px-3 py-1.5 text-xs text-slate-500 dark:text-white/50 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white rounded-md transition-colors"
                        >
                            Cancelar
                        </button>
                    </div>
                </PopoverContent>
            </Popover>
        )
    }

    if (severity === 'critical') {
        return (
            <AlertDialog open={open} onOpenChange={handleOpenChange}>
                {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
                <AlertDialogContent className="bg-transparent border-none shadow-none max-w-sm p-0">
                    <div className="bg-[#000000] border border-red-500/20 rounded-xl p-6 w-full relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-[40px] pointer-events-none" />
                        
                        <AlertDialogTitle className="text-base font-semibold text-red-400 mb-2 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" /> 
                            {title}
                        </AlertDialogTitle>
                        
                        <AlertDialogDescription className="text-sm text-white/60 leading-relaxed mb-4">
                            {description || `Você está prestes a excluir permanentemente ${itemName}. Esta ação é irreversível.`}
                        </AlertDialogDescription>

                        {requireInput && (
                            <div className="mb-4">
                                <p className="text-xs text-white/50 mb-2">
                                    Digite <span className="text-white font-mono select-all bg-white/10 px-1 rounded">{verificationText}</span> para apagar.
                                </p>
                                <input 
                                    type="text" 
                                    value={inputValue}
                                    onChange={(e) => setInputValue(e.target.value)}
                                    placeholder={verificationText} 
                                    className="w-full bg-[#050505] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-red-500/50 transition-colors placeholder:text-white/20" 
                                />
                            </div>
                        )}

                        <div className="flex justify-end gap-2 mt-2">
                            <Button variant="ghost" onClick={handleCancel} className="text-white/60 hover:text-white hover:bg-white/5 h-9" disabled={isLoading}>
                                Cancelar
                            </Button>
                            <Button 
                                onClick={handleConfirm} 
                                disabled={!canConfirm || isLoading}
                                className="h-9 bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 disabled:opacity-50"
                            >
                                {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                                Excluir
                            </Button>
                        </div>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        )
    }

    // MEDIUM SEVERITY (Default Vercel-like Modal)
    return (
        <AlertDialog open={open} onOpenChange={handleOpenChange}>
            {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
            <AlertDialogContent className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] shadow-2xl p-0 overflow-hidden sm:max-w-[425px]">
                <div className="p-6">
                    <AlertDialogTitle className="text-lg font-semibold text-slate-900 dark:text-[#ededed] mb-2">{title}</AlertDialogTitle>
                    <AlertDialogDescription className="text-sm text-slate-500 dark:text-white/60 leading-relaxed">
                        {description || (
                            <>
                                Tem certeza que deseja excluir <span className="font-mono text-slate-700 dark:text-white/80 bg-slate-100 dark:bg-white/5 px-1 rounded">{itemName}</span>? Esta ação não pode ser desfeita.
                            </>
                        )}
                    </AlertDialogDescription>
                </div>
                <div className="bg-slate-50 dark:bg-[#050505] border-t border-slate-200 dark:border-white/[0.08] p-4 flex justify-end gap-3">
                    <Button variant="ghost" onClick={handleCancel} disabled={isLoading} className="text-slate-500 dark:text-white/60 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/5">
                        Cancelar
                    </Button>
                    <Button 
                        onClick={handleConfirm} 
                        disabled={isLoading}
                        className="bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/20 border border-red-500/20"
                    >
                        {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                        Excluir
                    </Button>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    )
}
