"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import type { BankAccount } from "@/types/finance";

const TACTILE_BUTTON =
    "transition-[transform,translate,scale,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.96] motion-safe:active:duration-100";

interface DeleteAccountDialogProps {
    isOpen: boolean;
    account: BankAccount | null;
    onClose: () => void;
    onConfirm: () => void;
}

export function DeleteAccountDialog({
    isOpen,
    account,
    onClose,
    onConfirm,
}: DeleteAccountDialogProps) {
    const reducedMotion = useReducedMotion() ?? false;

    const containerVariants: Variants = {
        hidden: {},
        visible: {
            transition: {
                staggerChildren: reducedMotion ? 0 : 0.06,
                delayChildren: reducedMotion ? 0 : 0.04,
            },
        },
    };

    const itemVariants: Variants = {
        hidden: {
            opacity: 0,
            y: reducedMotion ? 0 : 10,
            scale: reducedMotion ? 1 : 0.985,
        },
        visible: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: reducedMotion
                ? { duration: 0.12, ease: "linear" }
                : { duration: 0.34, ease: AURORA_EASE },
        },
    };

    if (!account) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-white dark:bg-[#131316] border border-rose-500/30 rounded-xl shadow-xl sm:max-w-md text-foreground duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                <motion.div
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                    className="contents"
                >
                    <motion.div variants={itemVariants}>
                        <DialogHeader>
                            <DialogTitle className="group/dialog text-base font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                                <motion.span
                                    initial={reducedMotion ? false : { rotate: 6, scale: 0.9 }}
                                    animate={{ rotate: 0, scale: 1 }}
                                    transition={
                                        reducedMotion
                                            ? { duration: 0 }
                                            : { type: "spring", stiffness: 420, damping: 22 }
                                    }
                                    className="inline-flex transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/dialog:scale-110 motion-safe:group-hover/dialog:-rotate-6"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </motion.span>
                                <span>Excluir Conta Bancária?</span>
                            </DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground mt-2">
                                Tem certeza que deseja remover a conta{" "}
                                <strong className="text-foreground">{account.bankName}</strong>? O saldo desta conta deixará de
                                compor o seu capital líquido.
                            </DialogDescription>
                        </DialogHeader>
                    </motion.div>
                    <motion.div variants={itemVariants}>
                        <DialogFooter className="gap-2 mt-4">
                            <Button
                                variant="outline"
                                size="sm"
                                className={TACTILE_BUTTON}
                                onClick={onClose}
                            >
                                Cancelar
                            </Button>
                            <Button
                                variant="destructive"
                                size="sm"
                                className={TACTILE_BUTTON}
                                onClick={() => {
                                    onConfirm();
                                    onClose();
                                }}
                            >
                                Sim, excluir conta
                            </Button>
                        </DialogFooter>
                    </motion.div>
                </motion.div>
            </DialogContent>
        </Dialog>
    );
}
