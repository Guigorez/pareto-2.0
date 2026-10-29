"use client";

import React from "react";
import { Layers, CheckCircle2, ChevronRight, Scale, AlertTriangle, TrendingUp } from "lucide-react";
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
    // Conciliação Histórica de Capital ("Dinheiro Sumido")
    finalAporteHistorico?: number;
    finalLucroHistorico?: number;
    totalCapitalHistorico?: number;
    capitalAllocationDiff?: number;
    lastStockSync?: string | null;
    showBalances: boolean;
    onOpenDetails?: () => void;
    onOpenEditMetrics?: () => void;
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
    finalAporteHistorico = 0,
    finalLucroHistorico = 0,
    totalCapitalHistorico = 0,
    capitalAllocationDiff = 0,
    lastStockSync,
    showBalances,
    onOpenDetails,
    onOpenEditMetrics,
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
                                <span>Estoque Ativo (Galpão / Pronta Entrega)</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold">
                                    Ambar x Custo Real
                                </span>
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

            {/* 5. Seção CONCILIAÇÃO HISTÓRICA / RASTREAMENTO DE CAPITAL ("Dinheiro Sumido") */}
            <div className="pt-3 border-t border-border space-y-2.5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                        <Scale className="size-3.5 text-primary" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            3. Conciliação Histórica ("Dinheiro Sumido")
                        </span>
                    </div>
                    {onOpenEditMetrics && (
                        <button
                            type="button"
                            onClick={onOpenEditMetrics}
                            className="text-[10px] text-primary hover:underline font-medium cursor-pointer"
                        >
                            Ajustar Aportes
                        </button>
                    )}
                </div>

                {/* Quadro das Variáveis */}
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-muted/20 border border-border text-[11px]">
                    <div>
                        <span className="text-[10px] text-muted-foreground block">Total Aporte Histórico:</span>
                        <span className="font-mono font-semibold text-foreground">
                            {showBalances ? formatCurrency(finalAporteHistorico) : "••••"}
                        </span>
                    </div>
                    <div>
                        <span className="text-[10px] text-muted-foreground block">(+) Lucro Histórico:</span>
                        <span className="font-mono font-semibold text-foreground">
                            {showBalances ? formatCurrency(finalLucroHistorico) : "••••"}
                        </span>
                    </div>
                    <div className="col-span-2 pt-1.5 border-t border-border/40 flex justify-between items-center text-[10px]">
                        <span className="text-muted-foreground">(=) Total Fontes de Capital:</span>
                        <span className="font-mono font-bold text-foreground">
                            {showBalances ? formatCurrency(totalCapitalHistorico) : "••••"}
                        </span>
                    </div>
                    <div className="col-span-2 flex justify-between items-center text-[10px]">
                        <span className="text-muted-foreground">(-) Total Ativos Alocados:</span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {showBalances ? formatCurrency(totalAtivos) : "••••"}
                        </span>
                    </div>
                </div>

                {/* Box de Diagnóstico de Alocação de Capital */}
                {totalCapitalHistorico === 0 && finalAporteHistorico === 0 ? (
                    <div className="p-2.5 rounded-lg bg-muted/30 border border-dashed border-border flex items-center justify-between text-xs">
                        <span className="text-[11px] text-muted-foreground">
                            Informe o total de aportes históricos para calcular o dinheiro alocado.
                        </span>
                        {onOpenEditMetrics && (
                            <button
                                type="button"
                                onClick={onOpenEditMetrics}
                                className="text-[10px] text-primary font-semibold hover:underline cursor-pointer"
                            >
                                Definir
                            </button>
                        )}
                    </div>
                ) : Math.abs(capitalAllocationDiff) < 1 ? (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2 text-xs">
                        <CheckCircle2 className="size-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                            <div className="font-bold text-emerald-700 dark:text-emerald-300 text-xs">
                                100% Alocado — Diferença R$ 0,00
                            </div>
                            <p className="text-[10px] text-emerald-600/90 dark:text-emerald-400/90 leading-tight">
                                Todo o dinheiro de aportes e lucros da Novoon está perfeitamente localizado e alocado nos ativos operacionais. Zero dinheiro sumido.
                            </p>
                        </div>
                    </div>
                ) : capitalAllocationDiff < 0 ? (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-start gap-2 text-xs">
                        <AlertTriangle className="size-4 text-rose-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5 w-full">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-rose-700 dark:text-rose-300 text-xs">
                                    Capital Não Alocado ("Dinheiro Sumido")
                                </span>
                                <span className="font-mono font-extrabold text-xs text-rose-600 dark:text-rose-400">
                                    {showBalances ? `- ${formatCurrency(Math.abs(capitalAllocationDiff))}` : "••••"}
                                </span>
                            </div>
                            <p className="text-[10px] text-rose-600/90 dark:text-rose-400/90 leading-tight">
                                Há {showBalances ? formatCurrency(Math.abs(capitalAllocationDiff)) : "valores"} originados de aportes e lucros que não estão alocados em caixa, estoque, contêineres ou recebíveis.
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-start gap-2 text-xs">
                        <TrendingUp className="size-4 text-cyan-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5 w-full">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-cyan-700 dark:text-cyan-300 text-xs">
                                    Superávit de Ativos sobre Capital
                                </span>
                                <span className="font-mono font-extrabold text-xs text-cyan-600 dark:text-cyan-400">
                                    {showBalances ? `+ ${formatCurrency(capitalAllocationDiff)}` : "••••"}
                                </span>
                            </div>
                            <p className="text-[10px] text-cyan-600/90 dark:text-cyan-400/90 leading-tight">
                                Os ativos identificados superam os aportes e lucros históricos registrados em {showBalances ? formatCurrency(capitalAllocationDiff) : "••••"} (possíveis contas operacionais a pagar ou lucros não computados).
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
