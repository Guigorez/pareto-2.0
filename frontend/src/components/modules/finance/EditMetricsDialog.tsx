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
import { BareButton, Button } from "@/components/ui/button";
import { formatCurrency, parsePtBrNumber, cn } from "@/lib/utils";
import { computeOwnView, SPEC_OWN_DEFAULTS } from "@/lib/finance/patrimonio";
import type { MetricOverrides } from "@/types/finance";

/** undefined = nunca preenchido (usa valor da especificação); null = limpo pelo usuário. */
function initialManual(value: number | null | undefined, fallback: number): string {
    if (value === undefined) return String(fallback);
    if (value === null) return "";
    return String(value);
}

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
        marketplaceReceivablesPending: initialManual(metricOverrides.marketplaceReceivablesPending, SPEC_OWN_DEFAULTS.marketplaceReceivablesPending),
        marketplaceReceivablesAvailable: initialManual(metricOverrides.marketplaceReceivablesAvailable, SPEC_OWN_DEFAULTS.marketplaceReceivablesAvailable),
        inmetrosEmAndamento: initialManual(metricOverrides.inmetrosEmAndamento, SPEC_OWN_DEFAULTS.inmetrosEmAndamento),
        equipamentosEscritorio: initialManual(metricOverrides.equipamentosEscritorio, SPEC_OWN_DEFAULTS.equipamentosEscritorio),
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
        totalAporteHistorico: initialManual(metricOverrides.totalAporteHistorico, SPEC_OWN_DEFAULTS.totalAporteHistorico),
        lucroHistorico: initialManual(
            metricOverrides.lucroHistorico,
            defaultLucroHistorico || SPEC_OWN_DEFAULTS.lucroHistorico,
        ),
    });

    // Prévia em tempo real com a mesma regra da Posição Consolidada (operação própria)
    const optional = (s: string) => (s.trim() === "" ? null : parsePtBrNumber(s));
    const preview = computeOwnView({
        bankBalance: parsePtBrNumber(metricsForm.bankBalance),
        containers: parsePtBrNumber(metricsForm.containers),
        stock: parsePtBrNumber(metricsForm.stock),
        receivablesPending: optional(metricsForm.marketplaceReceivablesPending),
        receivablesAvailable: optional(metricsForm.marketplaceReceivablesAvailable),
        receivablesTotal: parsePtBrNumber(metricsForm.marketplaceReceivables),
        inmetros: parsePtBrNumber(metricsForm.inmetrosEmAndamento),
        equipamentos: parsePtBrNumber(metricsForm.equipamentosEscritorio),
        devedoresSocio: parsePtBrNumber(metricsForm.devedoresSocio),
        debtSocioAngelo: parsePtBrNumber(metricsForm.debtSocioAngelo),
        debtFinimp: parsePtBrNumber(metricsForm.debtFinimp),
        aporteHistorico: parsePtBrNumber(metricsForm.totalAporteHistorico),
        lucroHistorico: parsePtBrNumber(metricsForm.lucroHistorico),
    });
    const hasReceivablesSplit = preview.assets.some((a) => a.key === "receivables" && a.children);
    const valSocio = parsePtBrNumber(metricsForm.devedoresSocio);
    const valAtivos = preview.totalAssets;
    const valCapitalTotal = preview.expectedEquity;
    const valDiff = preview.reconciliationDiff;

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
            marketplaceReceivablesPending: parseField(metricsForm.marketplaceReceivablesPending),
            marketplaceReceivablesAvailable: parseField(metricsForm.marketplaceReceivablesAvailable),
            inmetrosEmAndamento: parseField(metricsForm.inmetrosEmAndamento),
            equipamentosEscritorio: parseField(metricsForm.equipamentosEscritorio),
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
                <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                    <Pencil className="size-4 text-indigo-500" />
                    <span>Editar Indicadores Patrimoniais & Aportes</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                    Ajuste os valores dos pilares operacionais, conciliação histórica de aportes e dívidas estruturadas.
                </DialogDescription>
            </DialogHeader>

            <div className="grid gap-3.5 py-3 max-h-[65vh] overflow-y-auto pr-1 text-xs">
                {/* 0. Destaque: Conciliação Histórica de Capital ("Dinheiro Sumido") */}
                <div className="space-y-2 p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20">
                    <div className="flex justify-between items-center">
                        <Label className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                            <Scale className="size-3.5" />
                            <span>Conciliação histórica de capital (&quot;Dinheiro Sumido&quot;)</span>
                        </Label>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                        Soma os aportes ao lucro histórico da Novoon e subtrai o total de ativos. Quanto mais próximo de zero, mais você sabe onde está alocado cada dinheiro da empresa.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                            <Label htmlFor="metric-aporte" className="text-[11px] font-medium text-foreground">
                                Total Aporte Histórico (R$)
                            </Label>
                            <Input
                                id="metric-aporte"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.totalAporteHistorico}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, totalAporteHistorico: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-lucro" className="text-[11px] font-medium text-foreground">
                                    Lucro Histórico (R$)
                                </Label>
                                {defaultLucroHistorico > 0 && (
                                    <BareButton
                                        type="button"
                                        onClick={() => setMetricsForm((prev) => ({ ...prev, lucroHistorico: String(defaultLucroHistorico) }))}
                                        className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <RotateCcw className="size-2.5" /> DRE
                                    </BareButton>
                                )}
                            </div>
                            <Input
                                id="metric-lucro"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.lucroHistorico}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, lucroHistorico: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>
                    </div>

                    {/* Preview da Diferença de Alocação */}
                    <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1 text-[11px] font-mono tabular-nums mt-1">
                        <div className="flex justify-between text-muted-foreground">
                            <span>Fontes (Aporte + Lucro):</span>
                            <span className="font-semibold text-foreground">{formatCurrency(valCapitalTotal)}</span>
                        </div>
                        <div className="flex justify-between text-muted-foreground">
                            <span>Ativos Totais Mapeados:</span>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(valAtivos)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60 text-xs font-semibold">
                            <span>Diferença de Conciliação:</span>
                            <span className={cn(
                                Math.abs(valDiff) < 1
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : valDiff < 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-indigo-600 dark:text-indigo-400"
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
                <div className="space-y-1.5 p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-bankBalance"
                            className="text-[11px] font-medium text-foreground flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-blue-500 shrink-0" />
                            <span className="truncate">Saldo Bancário (R$)</span>
                        </Label>
                        <BareButton
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, bankBalance: String(currentBankBalance) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(currentBankBalance)})
                        </BareButton>
                    </div>
                    <Input
                        id="metric-bankBalance"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.bankBalance}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, bankBalance: e.target.value }))}
                        className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                    />
                </div>

                {/* 2. Fábrica & No Mar */}
                <div className="space-y-1.5 p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-containers"
                            className="text-[11px] font-medium text-sky-600 dark:text-sky-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-sky-500 shrink-0" />
                            <span className="truncate">Fábrica & Em Trânsito / No Mar (R$)</span>
                        </Label>
                        <BareButton
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, containers: String(totalContainersValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalContainersValue)})
                        </BareButton>
                    </div>
                    <Input
                        id="metric-containers"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.containers}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, containers: e.target.value }))}
                        className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                    />
                </div>

                {/* 3. Estoque Ativo em Galpão */}
                <div className="space-y-1.5 p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-stock"
                            className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-amber-500 shrink-0" />
                            <span className="truncate">Estoque Galpão (Ambar x Real)</span>
                        </Label>
                        <BareButton
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({ ...prev, stock: String(totalStockValue) }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalStockValue)})
                        </BareButton>
                    </div>
                    <Input
                        id="metric-stock"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={metricsForm.stock}
                        onChange={(e) => setMetricsForm((prev) => ({ ...prev, stock: e.target.value }))}
                        className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                    />
                    <p className="text-[10px] text-muted-foreground">
                        Calculado automaticamente diariamente pelo estoque no ERP Ambar x custo unitário real.
                    </p>
                </div>

                {/* 4. Recebíveis de Marketplaces (Total e Abertura) */}
                <div className="space-y-2 p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between gap-2">
                        <Label
                            htmlFor="metric-marketplaceReceivables"
                            className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate"
                        >
                            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
                            <span className="truncate">Recebíveis Marketplaces (Total R$)</span>
                        </Label>
                        <BareButton
                            type="button"
                            onClick={() =>
                                setMetricsForm((prev) => ({
                                    ...prev,
                                    marketplaceReceivables: String(totalMarketplaceReceivables),
                                    marketplaceReceivablesPending: "",
                                    marketplaceReceivablesAvailable: "",
                                }))
                            }
                            className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            <RotateCcw className="size-2.5 shrink-0" /> Auto ({formatCurrency(totalMarketplaceReceivables)})
                        </BareButton>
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
                        className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                    />

                    <div className="pt-1.5 border-t border-zinc-200/60 dark:border-zinc-800/60 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                            <Label htmlFor="metric-rec-pending" className="text-[10px] font-medium text-foreground">
                                • A liberar (liquidação futura)
                            </Label>
                            <Input
                                id="metric-rec-pending"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.marketplaceReceivablesPending}
                                onChange={(e) =>
                                    setMetricsForm((prev) => ({ ...prev, marketplaceReceivablesPending: e.target.value }))
                                }
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>
                        <div>
                            <Label htmlFor="metric-rec-available" className="text-[10px] font-medium text-foreground">
                                • Disponível para saque (gráfica)
                            </Label>
                            <Input
                                id="metric-rec-available"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.marketplaceReceivablesAvailable}
                                onChange={(e) =>
                                    setMetricsForm((prev) => ({ ...prev, marketplaceReceivablesAvailable: e.target.value }))
                                }
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>
                    </div>
                    {hasReceivablesSplit && (
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                            Subcontas preenchidas: total considerado na conciliação = {formatCurrency(preview.assets.find(a => a.key === "receivables")?.value ?? 0)}.
                        </p>
                    )}
                </div>

                {/* 5. Intangíveis & Imobilizados da Operação Própria */}
                <div className="space-y-2 p-3 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80">
                    <Label className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-indigo-500 shrink-0" />
                        Certificações & Imobilizado (Operação Própria)
                    </Label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div>
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-inmetros" className="text-[10px] font-medium text-foreground">
                                    Inmetros em Andamento (R$)
                                </Label>
                                <BareButton
                                    type="button"
                                    onClick={() => setMetricsForm((prev) => ({ ...prev, inmetrosEmAndamento: String(SPEC_OWN_DEFAULTS.inmetrosEmAndamento) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer"
                                >
                                    <RotateCcw className="size-2.5" /> Padrão
                                </BareButton>
                            </div>
                            <Input
                                id="metric-inmetros"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.inmetrosEmAndamento}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, inmetrosEmAndamento: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-equipamentos" className="text-[10px] font-medium text-foreground">
                                    Equipamentos de Escritório (R$)
                                </Label>
                                <BareButton
                                    type="button"
                                    onClick={() => setMetricsForm((prev) => ({ ...prev, equipamentosEscritorio: String(SPEC_OWN_DEFAULTS.equipamentosEscritorio) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer"
                                >
                                    <RotateCcw className="size-2.5" /> Padrão
                                </BareButton>
                            </div>
                            <Input
                                id="metric-equipamentos"
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.equipamentosEscritorio}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, equipamentosEscritorio: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 mt-1 bg-white dark:bg-[#131316]"
                            />
                        </div>
                    </div>
                </div>

                {/* 6. Devedores (Créditos a Receber de Sócios) */}
                <div className="space-y-2 p-3 rounded-lg bg-indigo-500/5 border border-indigo-500/20">
                    <Label className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-indigo-500 shrink-0" />
                        Devedores (Sócio Investidor)
                    </Label>

                    <div>
                        <div className="flex justify-between text-[11px] mb-1">
                            <span className="text-muted-foreground">• Sócio Investidor:</span>
                            <span className="font-mono text-foreground font-semibold tabular-nums">{formatCurrency(valSocio)}</span>
                        </div>
                        <Input
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={metricsForm.devedoresSocio}
                            onChange={(e) => setMetricsForm((prev) => ({ ...prev, devedoresSocio: e.target.value }))}
                            className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                        />
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                        Nota: A carteira e os créditos intercompany da AnimoShop são geridos no botão específico da operação.
                    </p>
                </div>

                {/* 6. Dívidas & Passivos */}
                <div className="space-y-2 p-3 rounded-lg bg-rose-500/5 border border-rose-500/20">
                    <Label className="text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-rose-500 shrink-0" />
                        Dívidas & Financiamentos (Passivo)
                    </Label>

                    <div className="space-y-2 pt-1">
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• Mútuo Sócio (Ângelo):</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold tabular-nums">{formatCurrency(parsePtBrNumber(metricsForm.debtSocioAngelo))}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.debtSocioAngelo}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, debtSocioAngelo: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
                            />
                        </div>

                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-muted-foreground">• FINIMP Bancário (Importação):</span>
                                <span className="font-mono text-rose-600 dark:text-rose-400 font-semibold tabular-nums">{formatCurrency(parsePtBrNumber(metricsForm.debtFinimp))}</span>
                            </div>
                            <Input
                                type="text"
                                inputMode="decimal"
                                placeholder="0,00"
                                value={metricsForm.debtFinimp}
                                onChange={(e) => setMetricsForm((prev) => ({ ...prev, debtFinimp: e.target.value }))}
                                className="font-mono tabular-nums text-xs h-8 bg-white dark:bg-[#131316]"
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
                    className="gap-1 text-muted-foreground"
                    onClick={handleReset}
                >
                    <RotateCcw className="size-3" /> Restaurar Padrões
                </Button>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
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
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-lg text-foreground">
                <EditMetricsForm {...props} />
            </DialogContent>
        </Dialog>
    );
}
