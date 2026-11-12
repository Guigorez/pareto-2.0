"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { BankAccount } from "@/types/finance";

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
    if (!account) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-white dark:bg-[#131316] border border-rose-500/30 rounded-xl shadow-xl sm:max-w-md text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                        <Trash2 className="w-4 h-4" />
                        <span>Excluir Conta Bancária?</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground mt-2">
                        Tem certeza que deseja remover a conta{" "}
                        <strong className="text-foreground">{account.bankName}</strong>? O saldo desta conta deixará de
                        compor o seu capital líquido.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="gap-2 mt-4">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                    >
                        Sim, excluir conta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
