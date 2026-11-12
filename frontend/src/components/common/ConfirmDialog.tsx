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
            <DialogContent className="sm:max-w-sm p-6 rounded-xl border border-border shadow-2xl">
                <DialogHeader className="space-y-3">
                    <DialogTitle className="text-xl font-semibold tracking-tight text-foreground">
                        {title}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground leading-relaxed">
                        {description}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-8 flex gap-3 sm:justify-end">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        className="flex-1 sm:flex-none px-5"
                    >
                        {cancelLabel}
                    </Button>
                    <Button
                        variant={variant === "destructive" ? "destructive" : "default"}
                        size="sm"
                        onClick={() => {
                            onConfirm()
                            onClose()
                        }}
                        className="flex-1 sm:flex-none px-6"
                    >
                        {confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
