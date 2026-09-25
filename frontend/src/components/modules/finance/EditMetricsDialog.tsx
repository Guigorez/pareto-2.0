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
    totalMarketplaceReceivables: number;
    totalStockValue: number;
    totalContainersValue: number;
    defaultDevedoresAnimoshop?: number;
    defaultDevedoresSocio?: number;
    onSave: (overrides: MetricOverrides) => void;
    onReset: () => void;
    // Compatibilidade legada
    totalFutureReceivables?: number;
    totalOverdueReceivables?: number;
}

function EditMetricsForm({
    onClose,
    metricOverrides,
    currentBankBalance,
    totalMarketplaceReceivables,
    totalStockValue,
    totalContainersValue,
    defaultDevedoresAnimoshop = 600000,
    defaultDevedoresSocio = 70000,
    onSave,
    onReset,
}: Omit<EditMetricsDialogProps, "isOpen">) {
    const [metricsForm, setMetricsForm] = useState({
        bankBalance:
            metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null
                ? String(metricOverrides.bankBalance)
                : String(currentBankBalance),
        containers:
            metricOverrides.containers !== undefined && metricOverrides.containers !== null
                ? String(metricOverrides.containers)
                : String(totalContainersValue),
        stock:
            metricOverrides.stock !== undefined && metricOverrides.stock !== null
                ? String(metricOverrides.stock)
                : String(totalStockValue),
        marketplaceReceivables:
            metricOverrides.marketplaceReceivables !== undefined && metricOverrides.marketplaceReceivables !== null
                ? String(metricOverrides.marketplaceReceivables)
                : metricOverrides.futureReceivables !== undefined && metricOverrides.futureReceivables !== null
                ? String(metricOverrides.futureReceivables)
                : String(totalMarketplaceReceivables),
        devedoresAnimoshop:
            metricOverrides.devedoresAnimoshop !== undefined && metricOverrides.devedoresAnimoshop !== null
                ? String(metricOverrides.devedoresAnimoshop)
                : String(defaultDevedoresAnimoshop),
        devedoresSocio:
            metricOverrides.devedoresSocio !== undefined && metricOverrides.devedoresSocio !== null
                ? String(metricOverrides.devedoresSocio)
                : String(defaultDevedoresSocio),
        debtSocioAngelo:
            metricOverrides.debtSocioAngelo !== undefined && metricOverrides.debtSocioAngelo !== null
                ? String(metricOverrides.debtSocioAngelo)
                : "0",
        debtFinimp:
            metricOverrides.debtFinimp !== undefined && metricOverrides.debtFinimp !== null
                ? String(metricOverrides.debtFinimp)
                : "0",
    });

    const handleSave = () => {
        const newOverrides: MetricOverrides = {
            bankBalance: metricsForm.bankBalance !== "" ? Number(metricsForm.bankBalance) : null,
            containers: metricsForm.containers !== "" ? Number(metricsForm.containers) : null,
            stock: metricsForm.stock !== "" ? Number(metricsForm.stock) : null,
            marketplaceReceivables: metricsForm.marketplaceReceivables !== "" ? Number(metricsForm.marketplaceReceivables) : null,
            devedoresAnimoshop: metricsForm.devedoresAnimoshop !== "" ? Number(metricsForm.devedoresAnimoshop) : null,
            devedoresSocio: metricsForm.devedoresSocio !== "" ? Number(metricsForm.devedoresSocio) : null,
            debtSocioAngelo: metricsForm.debtSocioAngelo !== "" ? Number(metricsForm.debtSocioAngelo) : null,
            debtFinimp: metricsForm.debtFinimp !== "" ? Number(metricsForm.debtFinimp) : null,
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
                    <Pencil className="size-4 text-primary" />
                    <span>Editar Indicadores Patrimoniais</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Ajuste manualmente ou restaure os valores dos pilares operacionais, créditos e dívidas.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-3 max-h-[60vh] overflow-y-auto pr-1 text-xs">
                {/* 1. Saldo Bancário */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-bankBalance"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <span className="size-2 rounded-full bg-blue-500 shrink-0" />
                            Saldo Bancário (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, bankBalance: String(currentBankBalance) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                        >
                            <RotateCcw className="size-2.5" /> Auto ({formatCurrency(currentBankBalance)})
                        </button>
                    </div>
                    <Input
                        id="metric-bankBalance"
                        type="number"
                        step="0.01"
                        value={metricsForm.bankBalance}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, bankBalance: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 2. Fábrica & No Mar */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-containers"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <span className="size-2 rounded-full bg-cyan-500 shrink-0" />
                            Fábrica & Em Trânsito Marítimo (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, containers: String(totalContainersValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                        >
                            <RotateCcw className="size-2.5" /> Auto ({formatCurrency(totalContainersValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-containers"
                        type="number"
                        step="0.01"
                        value={metricsForm.containers}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, containers: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 3. Estoque Ativo em Galpão */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-stock"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                            Estoque Ativo em Galpão (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, stock: String(totalStockValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                        >
                            <RotateCcw className="size-2.5" /> Auto ({formatCurrency(totalStockValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-stock"
                        type="number"
                        step="0.01"
                        value={metricsForm.stock}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, stock: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 4. Recebíveis Marketplaces */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex justify-between items-center">
                        <Label
                            htmlFor="metric-marketplace"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5"
                        >
                            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                            Recebíveis de Marketplaces (R$)
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, marketplaceReceivables: String(totalMarketplaceReceivables) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                        >
                            <RotateCcw className="size-2.5" /> Auto ({formatCurrency(totalMarketplaceReceivables)})
                        </button>
                    </div>
                    <Input
                        id="metric-marketplace"
                        type="number"
                        step="0.01"
                        value={metricsForm.marketplaceReceivables}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, marketplaceReceivables: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 5. Devedores */}
                <div className="space-y-2 p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-purple-500 shrink-0" />
                        Devedores (Créditos a Receber)
                    </Label>

                    <div className="space-y-2 pt-1">
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Animoshop (Intercompany):</span>
                                <span className="font-mono text-foreground font-semibold">{formatCurrency(Number(metricsForm.devedoresAnimoshop) || 0)}</span>
                            </div>
                            <Input
                                type="number"
                                step="1000"
                                value={metricsForm.devedoresAnimoshop}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, devedoresAnimoshop: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Sócio Investidor:</span>
                                <span className="font-mono text-foreground font-semibold">{formatCurrency(Number(metricsForm.devedoresSocio) || 0)}</span>
                            </div>
                            <Input
                                type="number"
                                step="1000"
                                value={metricsForm.devedoresSocio}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, devedoresSocio: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>
                    </div>
                </div>

                {/* 6. Dívidas & Passivos */}
                <div className="space-y-2 p-3 rounded-lg bg-rose-500/5 border border-rose-500/20">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-rose-500 shrink-0" />
                        Dívidas & Financiamentos (Passivo)
                    </Label>

                    <div className="space-y-2 pt-1">
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Mútuo Sócio (Ângelo):</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold">{formatCurrency(Number(metricsForm.debtSocioAngelo) || 0)}</span>
                            </div>
                            <Input
                                type="number"
                                step="1000"
                                value={metricsForm.debtSocioAngelo}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, debtSocioAngelo: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• FINIMP Bancário (Importação):</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold">{formatCurrency(Number(metricsForm.debtFinimp) || 0)}</span>
                            </div>
                            <Input
                                type="number"
                                step="1000"
                                value={metricsForm.debtFinimp}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, debtFinimp: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between w-full pt-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={handleReset}
                >
                    <RotateCcw className="size-3 mr-1" /> Restaurar Padrões
                </Button>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-3 text-xs cursor-pointer"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        className="h-8 px-4 text-xs font-semibold rounded-lg cursor-pointer"
                        onClick={handleSave}
                    >
                        Salvar Ajustes
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}

export function EditMetricsDialog(props: EditMetricsDialogProps) {
    if (!props.isOpen) return null;

    return (
        <Dialog open={props.isOpen} onOpenChange={(open) => !open && props.onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[480px] text-foreground">
                <EditMetricsForm {...props} />
            </DialogContent>
        </Dialog>
    );
}
