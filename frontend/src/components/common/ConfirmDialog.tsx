'use client'

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

interface ConfirmDialogProps {
    isOpen: boolean
    onClose: () => void
    onConfirm: () => void
    title: string
    description: string
    confirmLabel?: string
    cancelLabel?: string
    variant?: 'default' | 'destructive'
}

export function ConfirmDialog({
    isOpen,
    onClose,
    onConfirm,
    title,
    description,
    confirmLabel = "OK",
    cancelLabel = "Cancelar",
    variant = "destructive"
}: ConfirmDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[400px] p-6 rounded-3xl border-none shadow-2xl">
                <DialogHeader className="space-y-3">
                    <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">
                        {title}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                        {description}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-8 flex gap-3 sm:justify-end">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        className="flex-1 sm:flex-none h-8 px-5 rounded-lg font-bold text-xs border-none bg-[#FFDEDE] text-[#702D4E] hover:bg-[#FFDEDE]/80 transition-all active:scale-95"
                    >
                        {cancelLabel}
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => {
                            onConfirm()
                            onClose()
                        }}
                        className="flex-1 sm:flex-none h-8 px-6 rounded-lg font-bold text-xs text-white bg-[#702D4E] hover:bg-[#702D4E]/90 transition-all active:scale-95"
                    >
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
