"use client";

import React, { useState } from "react";
import { Pencil, RotateCcw } from "lucide-react";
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
import { formatCurrency } from "@/lib/utils";
import type { MetricOverrides } from "@/types/finance";

interface EditMetricsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    metricOverrides: MetricOverrides;
    currentBankBalance: number;
    totalFutureReceivables: number;
    totalOverdueReceivables: number;
    totalStockValue: number;
    totalContainersValue: number;
    onSave: (overrides: MetricOverrides) => void;
    onReset: () => void;
}

function EditMetricsForm({
    onClose,
    metricOverrides,
    currentBankBalance,
    totalFutureReceivables,
    totalOverdueReceivables,
    totalStockValue,
    totalContainersValue,
    onSave,
    onReset,
}: Omit<EditMetricsDialogProps, "isOpen">) {
    const [metricsForm, setMetricsForm] = useState({
        bankBalance:
            metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null
                ? String(metricOverrides.bankBalance)
                : String(currentBankBalance),
        futureReceivables:
            metricOverrides.futureReceivables !== undefined && metricOverrides.futureReceivables !== null
                ? String(metricOverrides.futureReceivables)
                : String(totalFutureReceivables),
        overdueReceivables:
            metricOverrides.overdueReceivables !== undefined && metricOverrides.overdueReceivables !== null
                ? String(metricOverrides.overdueReceivables)
                : String(totalOverdueReceivables),
        stock:
            metricOverrides.stock !== undefined && metricOverrides.stock !== null
                ? String(metricOverrides.stock)
                : String(totalStockValue),
        containers:
            metricOverrides.containers !== undefined && metricOverrides.containers !== null
                ? String(metricOverrides.containers)
                : String(totalContainersValue),
    });

    const handleSave = () => {
        const newOverrides: MetricOverrides = {
            bankBalance: metricsForm.bankBalance !== "" ? Number(metricsForm.bankBalance) : null,
            futureReceivables: metricsForm.futureReceivables !== "" ? Number(metricsForm.futureReceivables) : null,
            overdueReceivables: metricsForm.overdueReceivables !== "" ? Number(metricsForm.overdueReceivables) : null,
            stock: metricsForm.stock !== "" ? Number(metricsForm.stock) : null,
            containers: metricsForm.containers !== "" ? Number(metricsForm.containers) : null,
        };
        onSave(newOverrides);
        onClose();
    };

    const handleReset = () => {
        onReset();
        onClose();
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                    <Pencil className="w-4 h-4 text-primary" />
                    <span>Editar Indicadores Consolidados</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Ajuste manualmente ou restaure os valores calculados automaticamente pelo sistema.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3 py-4 max-h-[60vh] overflow-y-auto pr-1">
                {/* Saldo Bancário */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-bankBalance"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <div className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white shrink-0" />
                            Saldo Bancário (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, bankBalance: String(currentBankBalance) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            title="Restaurar valor calculado das contas bancárias"
                        >
                            <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(currentBankBalance)})
                        </button>
                    </div>
                    <Input
                        id="metric-bankBalance"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                        value={metricsForm.bankBalance}
                        onChange={(e) => setMetricsForm({ ...metricsForm, bankBalance: e.target.value })}
                    />
                </div>

                {/* A Receber */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-futureReceivables"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                            A Receber (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({
                                    ...prev,
                                    futureReceivables: String(totalFutureReceivables),
                                }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            title="Restaurar valor calculado dos lançamentos"
                        >
                            <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalFutureReceivables)})
                        </button>
                    </div>
                    <Input
                        id="metric-futureReceivables"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                        value={metricsForm.futureReceivables}
                        onChange={(e) => setMetricsForm({ ...metricsForm, futureReceivables: e.target.value })}
                    />
                </div>

                {/* Aporte de Sócios */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-overdueReceivables"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <div className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                            Aporte do Sócio (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({
                                    ...prev,
                                    overdueReceivables: String(totalOverdueReceivables),
                                }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            title="Restaurar valor do sistema"
                        >
                            <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalOverdueReceivables)})
                        </button>
                    </div>
                    <Input
                        id="metric-overdueReceivables"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                        value={metricsForm.overdueReceivables}
                        onChange={(e) => setMetricsForm({ ...metricsForm, overdueReceivables: e.target.value })}
                    />
                </div>

                {/* Estoque */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-stock"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                            Estoque Ativo (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, stock: String(totalStockValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            title="Restaurar valor calculado do inventário"
                        >
                            <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalStockValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-stock"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                        value={metricsForm.stock}
                        onChange={(e) => setMetricsForm({ ...metricsForm, stock: e.target.value })}
                    />
                </div>

                {/* Containers */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-containers"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                            Containers em Trânsito (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, containers: String(totalContainersValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                            title="Restaurar valor calculado das importações"
                        >
                            <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalContainersValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-containers"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                        value={metricsForm.containers}
                        onChange={(e) => setMetricsForm({ ...metricsForm, containers: e.target.value })}
                    />
                </div>
            </div>

            <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-2 pt-3 border-t border-border">
                <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground text-xs w-full sm:w-auto cursor-pointer rounded-lg"
                    onClick={handleReset}
                >
                    Restaurar Automáticos
                </Button>
                <div className="flex gap-2 w-full sm:w-auto justify-end">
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
                    >
                        Salvar Valores
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}

export function EditMetricsDialog(props: EditMetricsDialogProps) {
    const { isOpen, onClose } = props;
    if (!isOpen) return null;

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[500px] text-foreground">
                <EditMetricsForm {...props} />
            </DialogContent>
        </Dialog>
    );
}
