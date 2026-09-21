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
                <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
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
                        className="h-10 text-lg font-bold font-display bg-background border-border shadow-2xs rounded-lg"
                        value={balance ?? ""}
                        onChange={(e) => setBalance(e.target.value === "" ? undefined : Number(e.target.value))}
                    />
                </div>
            </div>
            <DialogFooter className="gap-2">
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
                    className="h-8 px-4 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs rounded-lg"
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
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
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
