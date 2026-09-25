"use client";

import React from "react";
import { Layers, CheckCircle2, ChevronRight } from "lucide-react";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatCurrency, cn } from "@/lib/utils";

interface PatrimonioBreakdownCardProps {
    patrimonioLiquido: number;
    totalAtivos: number;
    totalDividas?: number;
    finalBankBalance: number;
    finalContainersValue: number;
    finalStockValue: number;
    finalMarketplaceReceivables: number;
    finalDevedoresTotal: number;
    finalDevedoresAnimoshop?: number;
    finalDevedoresSocio?: number;
    finalDebtSocioAngelo?: number;
    finalDebtFinimp?: number;
    showBalances: boolean;
    onOpenDetails?: () => void;
    className?: string;
    // Compatibilidade com props legadas
    patrimonioTotal?: number;
    finalFutureReceivables?: number;
    finalOverdueReceivables?: number;
}

export function PatrimonioBreakdownCard({
    patrimonioLiquido,
    totalAtivos,
    totalDividas = 0,
    finalBankBalance,
    finalContainersValue,
    finalStockValue,
    finalMarketplaceReceivables,
    finalDevedoresTotal,
    finalDevedoresAnimoshop = 600000,
    finalDevedoresSocio = 70000,
    finalDebtSocioAngelo = 0,
    finalDebtFinimp = 0,
    showBalances,
    onOpenDetails,
    className,
}: PatrimonioBreakdownCardProps) {
    const totalRef = totalAtivos || 1;

    return (
        <div className={cn("bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4", className)}>
            {/* 1. Header do Card */}
            <div className="flex items-start justify-between pb-3 border-b border-border">
                <div>
                    <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-1.5">
                        <Layers className="size-4 text-primary" />
                        <span>Posição Patrimonial Global</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Ativos operacionais vs. Dívidas estruturadas</p>
                </div>
                <div className="flex flex-col items-end gap-0.5">
                    <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">
                        Patrimônio Líquido
                    </span>
                    <span className="text-sm font-extrabold text-foreground font-mono tabular-nums">
                        {showBalances ? formatCurrency(patrimonioLiquido) : "••••"}
                    </span>
                    {onOpenDetails && (
                        <button
                            type="button"
                            onClick={onOpenDetails}
                            className="text-[10px] text-primary hover:underline cursor-pointer font-medium flex items-center gap-0.5 mt-0.5"
                        >
                            <span>Ver detalhes</span>
                            <ChevronRight className="size-3" />
                        </button>
                    )}
                </div>
            </div>

            {/* 2. Mini Faixa Resumo: Ativos vs Dívidas */}
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-muted/30 border border-border text-xs">
                <div>
                    <span className="text-[10px] text-muted-foreground block">Total de Ativos:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                        {showBalances ? formatCurrency(totalAtivos) : "••••"}
                    </span>
                </div>
                <div>
                    <span className="text-[10px] text-muted-foreground block">Dívidas & Passivos:</span>
                    <span className={cn(
                        "font-mono font-bold text-xs",
                        totalDividas > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground"
                    )}>
                        {showBalances ? (totalDividas > 0 ? `- ${formatCurrency(totalDividas)}` : "R$ 0,00") : "••••"}
                    </span>
                </div>
            </div>

            {/* 3. Seção ATIVOS (Onde o dinheiro está) */}
            <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <span>1. Ativos & Capital Alocado</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        {showBalances ? formatCurrency(totalAtivos) : "••••"}
                    </span>
                </div>

                <div className="space-y-2.5 text-xs">
                    {/* Item 1: Saldo Bancário */}
                    <div>
                        <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-blue-500" />
                                Saldo em Bancos (Liquidez Imediata)
                            </span>
                            <span className="font-mono font-semibold text-foreground">
                                {showBalances ? formatCurrency(finalBankBalance) : "••••"}
                            </span>
                        </div>
                        <ProgressBar value={finalBankBalance} max={totalRef} color="primary" />
                    </div>

                    {/* Item 2: Fábrica & No Mar */}
                    <div>
                        <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-cyan-500" />
                                Fábrica & Em Trânsito (No Mar)
                            </span>
                            <span className="font-mono font-semibold text-foreground">
                                {showBalances ? formatCurrency(finalContainersValue) : "••••"}
                            </span>
                        </div>
                        <ProgressBar value={finalContainersValue} max={totalRef} color="cyan" />
                    </div>

                    {/* Item 3: Estoque Ativo em Galpão */}
                    <div>
                        <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-amber-500" />
                                Estoque Ativo (Galpão / Pronta Entrega)
                            </span>
                            <span className="font-mono font-semibold text-foreground">
                                {showBalances ? formatCurrency(finalStockValue) : "••••"}
                            </span>
                        </div>
                        <ProgressBar value={finalStockValue} max={totalRef} color="amber" />
                    </div>

                    {/* Item 4: Recebíveis de Marketplaces */}
                    <div>
                        <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-emerald-500" />
                                Recebíveis de Marketplaces (ML / Amazon)
                            </span>
                            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {showBalances ? formatCurrency(finalMarketplaceReceivables) : "••••"}
                            </span>
                        </div>
                        <ProgressBar value={finalMarketplaceReceivables} max={totalRef} color="emerald" />
                    </div>

                    {/* Item 5: Devedores */}
                    <div title={`Animoshop: ${formatCurrency(finalDevedoresAnimoshop)} | Sócio Investidor: ${formatCurrency(finalDevedoresSocio)}`}>
                        <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                                <span className="size-2 rounded-full bg-purple-500" />
                                Devedores (Animoshop + Sócio)
                            </span>
                            <span className="font-mono font-semibold text-purple-600 dark:text-purple-400">
                                {showBalances ? formatCurrency(finalDevedoresTotal) : "••••"}
                            </span>
                        </div>
                        <ProgressBar value={finalDevedoresTotal} max={totalRef} color="purple" />
                    </div>
                </div>
            </div>

            {/* 4. Seção DÍVIDAS / PASSIVOS */}
            <div className="pt-3 border-t border-border space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    <span>2. Dívidas & Financiamentos (Passivo)</span>
                    <span className="font-mono font-semibold">
                        {showBalances ? (totalDividas > 0 ? `- ${formatCurrency(totalDividas)}` : "Sem dívidas") : "••••"}
                    </span>
                </div>

                {totalDividas > 0 ? (
                    <div className="space-y-1.5 text-xs">
                        {finalDebtSocioAngelo > 0 && (
                            <div className="flex justify-between items-center p-2 rounded-lg bg-muted/20 border border-border">
                                <div className="space-y-0.5">
                                    <div className="font-semibold text-foreground text-xs">Mútuo com Sócio (Ângelo)</div>
                                    <div className="text-[10px] text-muted-foreground font-sans">Juros subsidiados / quase nenhum</div>
                                </div>
                                <span className="font-mono font-bold text-xs text-rose-600 dark:text-rose-400">
                                    {showBalances ? `- ${formatCurrency(finalDebtSocioAngelo)}` : "••••"}
                                </span>
                            </div>
                        )}

                        {finalDebtFinimp > 0 && (
                            <div className="flex justify-between items-center p-2 rounded-lg bg-muted/20 border border-border">
                                <div className="space-y-0.5">
                                    <div className="font-semibold text-foreground text-xs">FINIMP Bancário (Importação)</div>
                                    <div className="text-[10px] text-muted-foreground font-sans">Financiamento de comércio exterior</div>
                                </div>
                                <span className="font-mono font-bold text-xs text-rose-600 dark:text-rose-400">
                                    {showBalances ? `- ${formatCurrency(finalDebtFinimp)}` : "••••"}
                                </span>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-2.5 rounded-lg bg-muted/20 border border-border flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 text-muted-foreground">
                            <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                            <span className="text-[11px]">Nenhuma dívida bancária ou mútuo contratado</span>
                        </div>
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                            100% Capital Próprio
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
}
