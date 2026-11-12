"use client";

import React, { useState } from "react";
import Image from "next/image";
import { CreditCard } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AVAILABLE_BANKS, BankAccount } from "@/types/finance";

interface AddAccountDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (newAccount: BankAccount) => void;
}

export function AddAccountDialog({ isOpen, onClose, onAdd }: AddAccountDialogProps) {
    const [formData, setFormData] = useState<Partial<BankAccount>>({});

    const handleClose = () => {
        setFormData({});
        onClose();
    };

    const handleAdd = () => {
        const selectedBank = AVAILABLE_BANKS.find((b) => b.id === formData.bankId);
        if (!selectedBank) return;

        const newAccount: BankAccount = {
            id: Date.now(),
            bankId: selectedBank.id,
            bankName: selectedBank.name,
            accountNumber: formData.accountNumber || "•••• •••• •••• 0000",
            balance: Number(formData.balance) || 0,
            color: selectedBank.color,
            logo: selectedBank.logo,
            logoUrl: selectedBank.logoUrl,
            brand: formData.brand || "Mastercard",
            description: formData.description,
        };

        onAdd(newAccount);
        handleClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-md text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-indigo-500" />
                        <span>Adicionar Nova Conta Bancária</span>
                    </DialogTitle>
                </DialogHeader>
                <div className="grid gap-3.5 py-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="bankSelect" className="text-[11px] font-medium text-foreground">
                            Instituição Bancária
                        </Label>
                        <Select
                            value={formData.bankId}
                            onValueChange={(val) => {
                                const selected = AVAILABLE_BANKS.find((b) => b.id === val);
                                setFormData({
                                    ...formData,
                                    bankId: val,
                                    color: selected?.color || formData.color,
                                });
                            }}
                        >
                            <SelectTrigger id="bankSelect" className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs w-full rounded-lg">
                                <SelectValue placeholder="Selecione um banco..." />
                            </SelectTrigger>
                            <SelectContent usePortal={false} className="bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-md rounded-lg">
                                {AVAILABLE_BANKS.map((bank) => (
                                    <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                        <div className="flex items-center gap-2">
                                            <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px] bg-white p-px shadow-xs">
                                                {bank.logoUrl ? (
                                                    <Image
                                                        src={bank.logoUrl}
                                                        alt={bank.name}
                                                        width={16}
                                                        height={16}
                                                        unoptimized
                                                        className="w-full h-full object-contain"
                                                    />
                                                ) : (
                                                    bank.logo
                                                )}
                                            </div>
                                            {bank.name}
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="accountNumber" className="text-[11px] font-medium text-foreground">
                            Identificador / 4 últimos dígitos
                        </Label>
                        <Input
                            id="accountNumber"
                            placeholder="•••• •••• •••• 1234"
                            className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs font-mono tabular-nums rounded-lg"
                            value={formData.accountNumber || ""}
                            onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="description" className="text-[11px] font-medium text-foreground">
                            Descrição / Finalidade
                        </Label>
                        <Input
                            id="description"
                            placeholder="Ex: Matriz, Reserva Operacional..."
                            className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs rounded-lg"
                            value={formData.description || ""}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="balance" className="text-[11px] font-medium text-foreground">
                            Saldo Inicial (R$)
                        </Label>
                        <Input
                            id="balance"
                            type="number"
                            placeholder="0.00"
                            className="h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs font-mono tabular-nums font-semibold rounded-lg"
                            value={formData.balance ?? ""}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    balance: e.target.value === "" ? undefined : Number(e.target.value),
                                })
                            }
                        />
                    </div>
                </div>

                <DialogFooter className="gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        size="sm"
                        onClick={handleAdd}
                        disabled={!formData.bankId}
                    >
                        Adicionar Conta
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
