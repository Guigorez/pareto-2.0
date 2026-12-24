'use client'
import { Input } from "@/components/ui/input"

import { useState } from 'react'
import { AlertTriangle, Trash2, Loader2, CheckCircle2 } from 'lucide-react'
import { BareButton, Button } from "@/components/ui/button"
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
                    className="w-56 p-1 bg-popover text-popover-foreground border-border rounded-xl shadow-xl z-[100]"
                >
                    <div className="px-3 py-2 border-b border-border/60 mb-1">
                        <p className="text-xs font-medium text-foreground">{title}</p>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <BareButton 
                            onClick={handleConfirm}
                            disabled={isLoading}
                            className="text-left px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-md transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none font-medium flex items-center cursor-pointer"
                        >
                            {isLoading ? <Loader2 className="w-3 h-3 mr-2 animate-spin" /> : null}
                            Excluir {itemName}
                        </BareButton>
                        <BareButton 
                            onClick={handleCancel}
                            disabled={isLoading}
                            className="text-left px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground rounded-md transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer"
                        >
                            Cancelar
                        </BareButton>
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
                    <div className="bg-card text-card-foreground border border-destructive/30 rounded-xl p-6 w-full relative overflow-hidden shadow-2xl motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95 motion-safe:slide-in-from-bottom-1 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-destructive/5 rounded-full blur-[40px] pointer-events-none motion-safe:animate-pulse-soft motion-reduce:animate-none" />
                        
                        <AlertDialogTitle className="text-base font-semibold text-destructive mb-2 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-50 motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:animate-none" /> 
                            {title}
                        </AlertDialogTitle>
                        
                        <AlertDialogDescription className="text-sm text-muted-foreground leading-relaxed mb-4">
                            {description || `Você está prestes a excluir permanentemente ${itemName}. Esta ação é irreversível.`}
                        </AlertDialogDescription>

                        {requireInput && (
                            <div className="mb-4">
                                <p className="text-xs text-muted-foreground mb-2">
                                    Digite <span className="text-foreground font-mono select-all bg-muted px-1 rounded">{verificationText}</span> para apagar.
                                </p>
                                <Input 
                                    type="text" 
                                    value={inputValue}
                                    onChange={(e) => setInputValue(e.target.value)}
                                    placeholder={verificationText} 
                                    aria-invalid={inputValue.length > 0 && !canConfirm}
                                    className={cn(
                                        "w-full bg-background border border-input rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:outline-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-muted-foreground/50 motion-reduce:transition-none",
                                        canConfirm
                                            ? "border-emerald-500/60 bg-emerald-500/[0.04] focus:border-emerald-500/70 focus:ring-2 focus:ring-emerald-500/15"
                                            : "focus:border-destructive/50"
                                    )} 
                                />
                                {canConfirm && (
                                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:animate-none">
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        Texto confirmado
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="flex justify-end gap-2 mt-2">
                            <Button variant="ghost" onClick={handleCancel} className="h-9" disabled={isLoading}>
                                Cancelar
                            </Button>
                            <Button 
                                onClick={handleConfirm} 
                                disabled={!canConfirm || isLoading}
                                className="h-9 bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/25 transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
                            >
                                {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin motion-reduce:animate-none" /> : null}
                                Excluir
                            </Button>
                        </div>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        )
    }

    // MEDIUM SEVERITY (MoleUI Modal)
    return (
        <AlertDialog open={open} onOpenChange={handleOpenChange}>
            {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
            <AlertDialogContent className="bg-card text-card-foreground border border-border shadow-2xl p-0 overflow-hidden sm:max-w-md">
                <div className="p-6">
                    <AlertDialogTitle className="text-lg font-semibold text-foreground mb-2">{title}</AlertDialogTitle>
                    <AlertDialogDescription className="text-sm text-muted-foreground leading-relaxed">
                        {description || (
                            <>
                                Tem certeza que deseja excluir <span className="font-mono text-foreground bg-muted px-1 rounded">{itemName}</span>? Esta ação não pode ser desfeita.
                            </>
                        )}
                    </AlertDialogDescription>
                </div>
                <div className="bg-muted/40 border-t border-border p-4 flex justify-end gap-3">
                    <Button variant="ghost" onClick={handleCancel} disabled={isLoading}>
                        Cancelar
                    </Button>
                    <Button 
                        onClick={handleConfirm} 
                        disabled={isLoading}
                        className="bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/25 transition-[background-color,color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
                    >
                        {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin motion-reduce:animate-none" /> : null}
                        Excluir
                    </Button>
                </div>
            </AlertDialogContent>
        </AlertDialog>
    )
}
