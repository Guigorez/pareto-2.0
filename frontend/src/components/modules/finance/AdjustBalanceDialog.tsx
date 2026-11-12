"use client";

import React, { useState } from "react";
import { DollarSign } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import type { BankAccount } from "@/types/finance";

interface AdjustBalanceDialogProps {
    isOpen: boolean;
    account: BankAccount | null;
    onClose: () => void;
    onSave: (newBalance: number) => void;
}

function AdjustBalanceForm({
    account,
    onClose,
    onSave,
}: {
    account: BankAccount;
    onClose: () => void;
    onSave: (val: number) => void;
}) {
    const [balance, setBalance] = useState<number | undefined>(account.balance);

    const handleSave = () => {
        const val = balance !== undefined && !isNaN(Number(balance)) ? Number(balance) : 0;
        onSave(val);
        onClose();
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    <span>Ajustar Saldo em Conta</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Atualize o saldo bancário da conta <strong className="text-foreground">{account.bankName}</strong>.
                </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3.5 py-4">
                <div className="space-y-1.5">
                    <Label htmlFor="adjust-balance" className="text-[11px] font-medium text-foreground">
                        Novo Saldo Atual (R$)
                    </Label>
                    <Input
                        id="adjust-balance"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-10 text-lg font-bold font-mono tabular-nums bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs rounded-lg"
                        value={balance ?? ""}
                        onChange={(e) => setBalance(e.target.value === "" ? undefined : Number(e.target.value))}
                    />
                </div>
            </div>
            <DialogFooter className="gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={onClose}
                >
                    Cancelar
                </Button>
                <Button
                    size="sm"
                    onClick={handleSave}
                >
                    Atualizar Saldo
                </Button>
            </DialogFooter>
        </>
    );
}

export function AdjustBalanceDialog({
    isOpen,
    account,
    onClose,
    onSave,
}: AdjustBalanceDialogProps) {
    if (!account) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-md text-foreground">
                <AdjustBalanceForm
                    key={account.id}
                    account={account}
                    onClose={onClose}
                    onSave={onSave}
                />
            </DialogContent>
        </Dialog>
    );
}
