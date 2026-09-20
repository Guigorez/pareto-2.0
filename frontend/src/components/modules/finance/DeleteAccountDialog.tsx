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
            <DialogContent className="bg-card border-rose-500/30 rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-bold font-display text-rose-600 flex items-center gap-2">
                        <Trash2 className="w-4 h-4 text-rose-600" />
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
                        className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        size="sm"
                        className="h-8 px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs rounded-lg"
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
