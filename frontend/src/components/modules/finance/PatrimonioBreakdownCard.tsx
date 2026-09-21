"use client";

import React from "react";
import { Layers } from "lucide-react";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatCurrency } from "@/lib/utils";

interface PatrimonioBreakdownCardProps {
    patrimonioTotal: number;
    finalBankBalance: number;
    finalFutureReceivables: number;
    finalOverdueReceivables: number;
    finalStockValue: number;
    finalContainersValue: number;
    showBalances: boolean;
    onOpenDetails?: () => void;
    className?: string;
}

export function PatrimonioBreakdownCard({
    patrimonioTotal,
    finalBankBalance,
    finalFutureReceivables,
    finalOverdueReceivables,
    finalStockValue,
    finalContainersValue,
    showBalances,
    onOpenDetails,
    className,
}: PatrimonioBreakdownCardProps) {
    const total = patrimonioTotal || 1;

    return (
        <div className={`bg-card border border-border rounded-lg p-5 shadow-2xs space-y-3.5 ${className || ""}`}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
                <div>
                    <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-primary" />
                        <span>Pilares de Patrimônio</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">Composição de ativos</p>
                </div>
                <div className="flex flex-col items-end gap-0.5">
                    <span className="text-xs font-bold text-foreground tabular-nums">
                        {showBalances ? formatCurrency(patrimonioTotal) : "••••"}
                    </span>
                    {onOpenDetails && (
                        <button
                            type="button"
                            onClick={onOpenDetails}
                            className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer font-medium"
                        >
                            Ver detalhes
                        </button>
                    )}
                </div>
            </div>

            <div className="space-y-2.5 text-xs">
                {/* Saldo Bancário */}
                <div>
                    <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-primary" />
                            Saldo em Bancos
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                            {showBalances ? formatCurrency(finalBankBalance) : "••••"}
                        </span>
                    </div>
                    <ProgressBar value={finalBankBalance} max={total} color="primary" />
                </div>

                {/* A Receber */}
                <div>
                    <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            Recebíveis Futuros
                        </span>
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {showBalances ? formatCurrency(finalFutureReceivables) : "••••"}
                        </span>
                    </div>
                    <ProgressBar value={finalFutureReceivables} max={total} color="emerald" />
                </div>

                {/* Aporte de Sócios */}
                <div>
                    <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-rose-500" />
                            Aporte de Sócios
                        </span>
                        <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                            {showBalances ? formatCurrency(finalOverdueReceivables) : "••••"}
                        </span>
                    </div>
                    <ProgressBar value={finalOverdueReceivables} max={total} color="rose" />
                </div>

                {/* Estoque Ativo */}
                <div>
                    <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-500" />
                            Estoque Ativo
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                            {showBalances ? formatCurrency(finalStockValue) : "••••"}
                        </span>
                    </div>
                    <ProgressBar value={finalStockValue} max={total} color="amber" />
                </div>

                {/* Containers */}
                <div>
                    <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-500" />
                            Contêineres em Trânsito
                        </span>
                        <span className="font-mono font-semibold text-foreground">
                            {showBalances ? formatCurrency(finalContainersValue) : "••••"}
                        </span>
                    </div>
                    <ProgressBar value={finalContainersValue} max={total} color="blue" />
                </div>
            </div>
        </div>
    );
}
