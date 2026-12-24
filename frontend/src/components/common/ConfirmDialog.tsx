'use client'

import { motion, useReducedMotion } from "framer-motion"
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
    const reduced = useReducedMotion()
    const contentInitial = reduced ? { opacity: 0 } : { opacity: 0, y: 10 }
    const contentAnimate = { opacity: 1, y: 0 }
    const contentTransition = reduced
        ? { duration: 0 }
        : { type: "spring" as const, stiffness: 380, damping: 30, mass: 0.75 }

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-sm p-6 rounded-xl border border-border shadow-2xl duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                <motion.div
                    initial={contentInitial}
                    animate={contentAnimate}
                    transition={contentTransition}
                >
                    <DialogHeader className="space-y-3">
                        <DialogTitle className="text-xl font-semibold tracking-tight text-foreground">
                            {title}
                        </DialogTitle>
                        <DialogDescription className="text-sm text-muted-foreground leading-relaxed">
                            {description}
                        </DialogDescription>
                    </DialogHeader>
                </motion.div>
                <motion.div
                    initial={contentInitial}
                    animate={contentAnimate}
                    transition={
                        reduced
                            ? { duration: 0 }
                            : { ...contentTransition, delay: 0.05 }
                    }
                >
                    <DialogFooter className="mt-8 flex gap-3 sm:justify-end">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                            className="flex-1 sm:flex-none px-5 transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-out motion-safe:active:scale-[0.97]"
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
                            className="flex-1 sm:flex-none px-6 transition-[transform,background-color,color,box-shadow] duration-200 ease-out motion-safe:active:scale-[0.97]"
                        >
                            {confirmLabel}
                        </Button>
                    </DialogFooter>
                </motion.div>
            </DialogContent>
        </Dialog>
    )
}
