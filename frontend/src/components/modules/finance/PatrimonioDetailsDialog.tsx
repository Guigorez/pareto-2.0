"use client";

import React from "react";
import { Layers } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

interface PatrimonioDetailsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    accountsCount: number;
    finalBankBalance: number;
    finalFutureReceivables: number;
    finalOverdueReceivables: number;
    finalStockValue: number;
    finalContainersValue: number;
    patrimonioTotal: number;
    showBalances: boolean;
}

export function PatrimonioDetailsDialog({
    isOpen,
    onClose,
    accountsCount,
    finalBankBalance,
    finalFutureReceivables,
    finalOverdueReceivables,
    finalStockValue,
    finalContainersValue,
    patrimonioTotal,
    showBalances,
}: PatrimonioDetailsDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[480px] text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary" />
                        <span>Composição Patrimonial Global</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Detalhamento dos 5 pilares de capital e ativos da empresa.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4 space-y-3">
                    <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full bg-zinc-900 dark:bg-white" />
                                Saldo Bancário Líquido
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                                {accountsCount} contas bancárias ativas
                            </div>
                        </div>
                        <span className="font-mono font-bold text-sm text-foreground">
                            {showBalances ? formatCurrency(finalBankBalance) : "••••"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                Recebíveis Futuros (A Receber)
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">Títulos a vencer</div>
                        </div>
                        <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                            {showBalances ? formatCurrency(finalFutureReceivables) : "••••"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                Futuro Aporte de Sócios
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">Aportes previstos / atrasados</div>
                        </div>
                        <span className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400">
                            {showBalances ? formatCurrency(finalOverdueReceivables) : "••••"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                Estoque Ativo
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                                Custo de mercadoria armazenada
                            </div>
                        </div>
                        <span className="font-mono font-bold text-sm text-foreground">
                            {showBalances ? formatCurrency(finalStockValue) : "••••"}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                        <div>
                            <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                                Contêineres em Trânsito
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">Importações em andamento</div>
                        </div>
                        <span className="font-mono font-bold text-sm text-foreground">
                            {showBalances ? formatCurrency(finalContainersValue) : "••••"}
                        </span>
                    </div>

                    <div className="p-4 rounded-lg bg-zinc-900 text-white flex items-center justify-between mt-2">
                        <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                                Patrimônio Consolidado Total
                            </div>
                            <div className="text-[11px] text-zinc-400">Soma de todos os ativos</div>
                        </div>
                        <span className="font-mono font-bold text-base text-white">
                            {showBalances ? formatCurrency(patrimonioTotal) : "••••"}
                        </span>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        size="sm"
                        className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg"
                        onClick={onClose}
                    >
                        Fechar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
