"use client";

import React, { useState } from "react";
import { Pencil, RotateCcw, Scale } from "lucide-react";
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
import { formatCurrency, parsePtBrNumber, cn } from "@/lib/utils";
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
    defaultLucroHistorico?: number;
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
    defaultDevedoresAnimoshop = 0,
    defaultDevedoresSocio = 0,
    defaultLucroHistorico = 0,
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
        totalAporteHistorico:
            metricOverrides.totalAporteHistorico !== undefined && metricOverrides.totalAporteHistorico !== null
                ? String(metricOverrides.totalAporteHistorico)
                : "0",
        lucroHistorico:
            metricOverrides.lucroHistorico !== undefined && metricOverrides.lucroHistorico !== null
                ? String(metricOverrides.lucroHistorico)
                : String(defaultLucroHistorico || 0),
    });

    // Cálculos dinâmicos em tempo real dentro do modal com suporte a pt-BR (vírgula e ponto)
    const valBank = parsePtBrNumber(metricsForm.bankBalance);
    const valContainers = parsePtBrNumber(metricsForm.containers);
    const valStock = parsePtBrNumber(metricsForm.stock);
    const valMarketplace = parsePtBrNumber(metricsForm.marketplaceReceivables);
    const valAnimoshop = parsePtBrNumber(metricsForm.devedoresAnimoshop);
    const valSocio = parsePtBrNumber(metricsForm.devedoresSocio);

    const valAtivos = valBank + valContainers + valStock + valMarketplace + valAnimoshop + valSocio;

    const valAporte = parsePtBrNumber(metricsForm.totalAporteHistorico);
    const valLucro = parsePtBrNumber(metricsForm.lucroHistorico);
    const valCapitalTotal = valAporte + valLucro;

    const valDiff = valAtivos - valCapitalTotal;

    const handleSave = () => {
        const parseField = (str: string): number | null => {
            if (str === null || str === undefined || String(str).trim() === "") return null;
            const n = parsePtBrNumber(str);
            return isNaN(n) ? null : n;
        };

        const newOverrides: MetricOverrides = {
            bankBalance: parseField(metricsForm.bankBalance),
            containers: parseField(metricsForm.containers),
            stock: parseField(metricsForm.stock),
            marketplaceReceivables: parseField(metricsForm.marketplaceReceivables),
            devedoresAnimoshop: parseField(metricsForm.devedoresAnimoshop),
            devedoresSocio: parseField(metricsForm.devedoresSocio),
            debtSocioAngelo: parseField(metricsForm.debtSocioAngelo),
            debtFinimp: parseField(metricsForm.debtFinimp),
            totalAporteHistorico: parseField(metricsForm.totalAporteHistorico),
            lucroHistorico: parseField(metricsForm.lucroHistorico),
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
                    <span>Editar Indicadores Patrimoniais & Aportes</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Ajuste os valores dos pilares operacionais, conciliação histórica de aportes e dívidas estruturadas.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-3 max-h-[65vh] overflow-y-auto pr-1 text-xs">
                {/* 0. Destaque: Conciliação Histórica de Capital ("Dinheiro Sumido") */}
                <div className="space-y-2 p-3 rounded-xl bg-primary/5 border border-primary/20">
                    <div className="flex justify-between items-center">
                        <Label className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Scale className="size-3.5" />
                            <span>Conciliação Histórica de Capital ("Dinheiro Sumido")</span>
                        </Label>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                        Soma os aportes ao lucro histórico da Novoon e subtrai o total de ativos. Quanto mais próximo de zero, mais você sabe onde está alocado cada dinheiro da empresa.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                            <Label htmlFor="metric-aporte" className="text-[10px] font-semibold text-foreground">
                                Total Aporte Histórico (R$)
                            </Label>
                            <Input
                                id="metric-aporte"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.totalAporteHistorico}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, totalAporteHistorico: e.target.value }))}
                                className="font-mono text-xs h-8 mt-1"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-lucro" className="text-[10px] font-semibold text-foreground">
                                    Lucro Histórico (R$)
                                </Label>
                                {defaultLucroHistorico > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setMetricsForm((prev) => ({ ...prev, lucroHistorico: String(defaultLucroHistorico) }))}
                                        className="text-[9px] text-muted-foreground hover:text-foreground flex items-center gap-0.5"
                                    >
                                        <RotateCcw className="size-2" /> DRE
                                    </button>
                                )}
                            </div>
                            <Input
                                id="metric-lucro"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.lucroHistorico}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, lucroHistorico: e.target.value }))}
                                className="font-mono text-xs h-8 mt-1"
                            />
                        </div>
                    </div>

                    {/* Preview da Diferença de Alocação */}
                    <div className="p-2 rounded-lg bg-background border border-border space-y-1 text-[11px] font-mono mt-1">
                        <div className="flex justify-between text-muted-foreground">
                            <span>Fontes (Aporte + Lucro):</span>
                            <span className="font-semibold text-foreground">{formatCurrency(valCapitalTotal)}</span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                            <span>Ativos Totais Mapeados:</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(valAtivos)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-border/50 text-xs font-bold">
                            <span>Diferença de Conciliação:</span>
                            <span className={cn(
                                Math.abs(valDiff) < 1
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : valDiff < 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-cyan-600 dark:text-cyan-400"
                            )}>
                                {Math.abs(valDiff) < 1
                                    ? "R$ 0,00 (100% Alocado)"
                                    : valDiff < 0
                                    ? `- ${formatCurrency(Math.abs(valDiff))} (Sumido / Não alocado)`
                                    : `+ ${formatCurrency(valDiff)} (Superávit de ativos)`}
                            </span>
                        </div>
                    </div>
                </div>

                {/* 1. Saldo Bancário */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-bankBalance"
                            className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-blue-500 shrink-0" />
                            <span className="truncate">Saldo Bancário (R$)</span>
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, bankBalance: String(currentBankBalance) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(currentBankBalance)})
                        </button>
                    </div>
                    <Input
                        id="metric-bankBalance"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.bankBalance}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, bankBalance: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 2. Fábrica & No Mar */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-containers"
                            className="text-[11px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-cyan-500 shrink-0" />
                            <span className="truncate">Fábrica & Em Trânsito / No Mar (R$)</span>
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, containers: String(totalContainersValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalContainersValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-containers"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.containers}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, containers: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 3. Estoque Ativo em Galpão */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-stock"
                            className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                            <span className="truncate">Estoque Galpão (Ambar x Real)</span>
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, stock: String(totalStockValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalStockValue)})
                        </button>
                    </div>
                    <Input
                        id="metric-stock"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.stock}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, stock: e.target.value }))}
                        className="font-mono text-xs h-8"
                    />
                    <p className="text-[10px] text-muted-foreground">
                        Calculado automaticamente diariamente pelo estoque no ERP Ambar x custo unitário real.
                    </p>
                </div>

                {/* 4. Recebíveis de Marketplaces */}
                <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-marketplaceReceivables"
                            className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                            <span className="truncate">Recebíveis Marketplaces (R$)</span>
                        </Label>
                        <button
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({
                                    ...prev,
                                    marketplaceReceivables: String(totalMarketplaceReceivables),
                                }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalMarketplaceReceivables)})
                        </button>
                    </div>
                    <Input
                        id="metric-marketplaceReceivables"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.marketplaceReceivables}
                        onChange={(e) =>
                            setMetricsForm((prev) => ({ ...prev, marketplaceReceivables: e.target.value }))
                        }
                        className="font-mono text-xs h-8"
                    />
                </div>

                {/* 5. Devedores (Créditos a Receber) */}
                <div className="space-y-2 p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-purple-500 shrink-0" />
                        Devedores (Créditos a Receber)
                    </Label>

                    <div className="space-y-2 pt-1">
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Animoshop (Intercompany):</span>
                                <span className="font-mono text-foreground font-semibold">{formatCurrency(valAnimoshop)}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.devedoresAnimoshop}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, devedoresAnimoshop: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Sócio Investidor:</span>
                                <span className="font-mono text-foreground font-semibold">{formatCurrency(valSocio)}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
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
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold">{formatCurrency(parsePtBrNumber(metricsForm.debtSocioAngelo))}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.debtSocioAngelo}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, debtSocioAngelo: e.target.value }))}
                                className="font-mono text-xs h-8"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• FINIMP Bancário (Importação):</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold">{formatCurrency(parsePtBrNumber(metricsForm.debtFinimp))}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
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
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[500px] text-foreground">
                <EditMetricsForm {...props} />
            </DialogContent>
        </Dialog>
    );
}
