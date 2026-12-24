"use client";

import React, { useState } from "react";
import Image from "next/image";
import { CreditCard } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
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
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import { cn } from "@/lib/utils";
import { AVAILABLE_BANKS, BankAccount } from "@/types/finance";

const TACTILE_BUTTON =
    "transition-[transform,translate,scale,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.96] motion-safe:active:duration-100";

const FIELD_MOTION =
    "transition-[border-color,box-shadow,background-color,translate] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:focus-visible:-translate-y-px";

interface AddAccountDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (newAccount: BankAccount) => void;
}

export function AddAccountDialog({ isOpen, onClose, onAdd }: AddAccountDialogProps) {
    const [formData, setFormData] = useState<Partial<BankAccount>>({});
    const [bankError, setBankError] = useState(false);
    const reducedMotion = useReducedMotion() ?? false;

    const containerVariants: Variants = {
        hidden: {},
        visible: {
            transition: {
                staggerChildren: reducedMotion ? 0 : 0.055,
                delayChildren: reducedMotion ? 0 : 0.05,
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

    const handleClose = () => {
        setFormData({});
        setBankError(false);
        onClose();
    };

    const handleAdd = () => {
        const selectedBank = AVAILABLE_BANKS.find((b) => b.id === formData.bankId);
        if (!selectedBank) {
            setBankError(true);
            return;
        }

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
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-md text-foreground duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                <motion.div
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                    className="contents"
                >
                    <motion.div variants={itemVariants}>
                        <DialogHeader>
                            <DialogTitle className="group/dialog text-base font-semibold text-foreground flex items-center gap-2">
                                <motion.span
                                    initial={reducedMotion ? false : { rotate: -8, scale: 0.9 }}
                                    animate={{ rotate: 0, scale: 1 }}
                                    transition={
                                        reducedMotion
                                            ? { duration: 0 }
                                            : { type: "spring", stiffness: 420, damping: 22 }
                                    }
                                    className="inline-flex transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/dialog:scale-110 motion-safe:group-hover/dialog:-rotate-6"
                                >
                                    <CreditCard className="w-4 h-4 text-indigo-500" />
                                </motion.span>
                                <span>Adicionar Nova Conta Bancária</span>
                            </DialogTitle>
                        </DialogHeader>
                    </motion.div>

                    <motion.div
                        className="grid gap-3.5 py-4"
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                    >
                        <motion.div variants={itemVariants} className="space-y-1.5">
                            <Label htmlFor="bankSelect" className="text-[11px] font-medium text-foreground">
                                Instituição Bancária
                            </Label>
                            <motion.div
                                animate={bankError ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
                                transition={
                                    reducedMotion
                                        ? { duration: 0 }
                                        : { duration: 0.36, ease: AURORA_EASE }
                                }
                            >
                                <Select
                                    value={formData.bankId}
                                    onValueChange={(val) => {
                                        const selected = AVAILABLE_BANKS.find((b) => b.id === val);
                                        setBankError(false);
                                        setFormData({
                                            ...formData,
                                            bankId: val,
                                            color: selected?.color || formData.color,
                                        });
                                    }}
                                >
                                    <SelectTrigger
                                        id="bankSelect"
                                        aria-invalid={bankError || undefined}
                                        className={cn(
                                            "h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs w-full rounded-lg",
                                            FIELD_MOTION,
                                            bankError &&
                                                "border-rose-500/70 dark:border-rose-400/70 ring-2 ring-rose-500/15 dark:ring-rose-400/15"
                                        )}
                                    >
                                        <SelectValue placeholder="Selecione um banco..." />
                                    </SelectTrigger>
                                    <SelectContent className="bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-md rounded-lg">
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
                            </motion.div>
                            {bankError && (
                                <motion.p
                                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                        duration: reducedMotion ? 0.1 : 0.22,
                                        ease: AURORA_EASE,
                                    }}
                                    role="alert"
                                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400"
                                >
                                    Selecione uma instituição bancária.
                                </motion.p>
                            )}
                        </motion.div>

                        <motion.div variants={itemVariants} className="space-y-1.5">
                            <Label htmlFor="accountNumber" className="text-[11px] font-medium text-foreground">
                                Identificador / 4 últimos dígitos
                            </Label>
                            <Input
                                id="accountNumber"
                                placeholder="•••• •••• •••• 1234"
                                className={cn(
                                    "h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs font-mono tabular-nums rounded-lg",
                                    FIELD_MOTION
                                )}
                                value={formData.accountNumber || ""}
                                onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                            />
                        </motion.div>

                        <motion.div variants={itemVariants} className="space-y-1.5">
                            <Label htmlFor="description" className="text-[11px] font-medium text-foreground">
                                Descrição / Finalidade
                            </Label>
                            <Input
                                id="description"
                                placeholder="Ex: Matriz, Reserva Operacional..."
                                className={cn(
                                    "h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs rounded-lg",
                                    FIELD_MOTION
                                )}
                                value={formData.description || ""}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            />
                        </motion.div>

                        <motion.div variants={itemVariants} className="space-y-1.5">
                            <Label htmlFor="balance" className="text-[11px] font-medium text-foreground">
                                Saldo Inicial (R$)
                            </Label>
                            <Input
                                id="balance"
                                type="number"
                                placeholder="0.00"
                                className={cn(
                                    "h-8 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs font-mono tabular-nums font-semibold rounded-lg",
                                    FIELD_MOTION
                                )}
                                value={formData.balance ?? ""}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        balance: e.target.value === "" ? undefined : Number(e.target.value),
                                    })
                                }
                            />
                        </motion.div>
                    </motion.div>

                    <motion.div variants={itemVariants}>
                        <DialogFooter className="gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className={TACTILE_BUTTON}
                                onClick={handleClose}
                            >
                                Cancelar
                            </Button>
                            <Button
                                size="sm"
                                className={TACTILE_BUTTON}
                                onClick={handleAdd}
                                disabled={!formData.bankId}
                            >
                                Adicionar Conta
                            </Button>
                        </DialogFooter>
                    </motion.div>
                </motion.div>
            </DialogContent>
        </Dialog>
    );
}
