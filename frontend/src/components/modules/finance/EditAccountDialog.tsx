"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Edit2 } from "lucide-react";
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

interface EditAccountDialogProps {
    isOpen: boolean;
    account: BankAccount | null;
    onClose: () => void;
    onSave: (updatedAccount: BankAccount) => void;
    onDelete: (account: BankAccount) => void;
}

function EditAccountForm({
    account,
    onClose,
    onSave,
    onDelete,
}: {
    account: BankAccount;
    onClose: () => void;
    onSave: (updatedAccount: BankAccount) => void;
    onDelete: (account: BankAccount) => void;
}) {
    const [formData, setFormData] = useState<Partial<BankAccount>>({
        ...account,
        bankId: account.bankId || "",
    });

    const handleSave = () => {
        const selectedBank = AVAILABLE_BANKS.find((b) => b.id === formData.bankId);

        const updatedAccount: BankAccount = {
            ...account,
            ...(selectedBank
                ? {
                      bankId: selectedBank.id,
                      bankName: selectedBank.name,
                      color: selectedBank.color,
                      logo: selectedBank.logo,
                      logoUrl: selectedBank.logoUrl,
                  }
                : {}),
            accountNumber: formData.accountNumber || account.accountNumber || "•••• •••• •••• 0000",
            brand: formData.brand || account.brand || "Mastercard",
            description: formData.description,
            ...(formData.balance !== undefined && !isNaN(Number(formData.balance))
                ? { balance: Number(formData.balance) }
                : {}),
        };

        onSave(updatedAccount);
        onClose();
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                    <Edit2 className="w-4 h-4 text-primary" />
                    <span>Editar {account.bankName}</span>
                </DialogTitle>
            </DialogHeader>
            <div className="grid gap-3.5 py-4">
                <div className="space-y-1.5">
                    <Label htmlFor="editBankSelect" className="text-[11px] font-medium text-foreground">
                        Instituição Bancária
                    </Label>
                    <Select
                        value={formData.bankId}
                        onValueChange={(val) => setFormData({ ...formData, bankId: val })}
                    >
                        <SelectTrigger id="editBankSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full rounded-lg">
                            <SelectValue placeholder="Selecione um banco..." />
                        </SelectTrigger>
                        <SelectContent usePortal={false} className="bg-card border-border shadow-md rounded-lg">
                            {AVAILABLE_BANKS.map((bank) => (
                                <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                    <div className="flex items-center gap-2">
                                        <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px] bg-white p-[1px] shadow-xs">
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
                    <Label htmlFor="edit-accountNumber" className="text-[11px] font-medium text-foreground">
                        Número do Cartão / Conta
                    </Label>
                    <Input
                        id="edit-accountNumber"
                        placeholder="•••• •••• •••• 1234"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-mono rounded-lg"
                        value={formData.accountNumber || ""}
                        onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="edit-description" className="text-[11px] font-medium text-foreground">
                        Descrição
                    </Label>
                    <Input
                        id="edit-description"
                        placeholder="Ex: Matriz, Filial RJ..."
                        className="h-8 text-xs bg-background border-border shadow-2xs rounded-lg"
                        value={formData.description || ""}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    />
                </div>
            </div>

            <DialogFooter className="gap-2 justify-between">
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                    onClick={() => {
                        onClose();
                        onDelete(account);
                    }}
                >
                    Excluir Conta
                </Button>
                <div className="flex gap-2">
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
                        className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs rounded-lg"
                        onClick={handleSave}
                        disabled={!formData.bankId}
                    >
                        Salvar
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}

export function EditAccountDialog({
    isOpen,
    account,
    onClose,
    onSave,
    onDelete,
}: EditAccountDialogProps) {
    if (!account) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                <EditAccountForm
                    key={account.id}
                    account={account}
                    onClose={onClose}
                    onSave={onSave}
                    onDelete={onDelete}
                />
            </DialogContent>
        </Dialog>
    );
}
