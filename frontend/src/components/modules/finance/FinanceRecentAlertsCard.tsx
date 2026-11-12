"use client";

import React from "react";
import Link from "next/link";
import { Clock, ChevronRight, AlertCircle, CheckCircle2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import type { FinancialPosting } from "@/types/finance";

interface FinanceRecentAlertsCardProps {
    urgentPostings: FinancialPosting[];
    latestPaidPostings: FinancialPosting[];
    showBalances: boolean;
    className?: string;
}

export function FinanceRecentAlertsCard({
    urgentPostings,
    latestPaidPostings,
    showBalances,
    className,
}: FinanceRecentAlertsCardProps) {
    return (
        <div className={`rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs space-y-4 ${className || ""} card-surface-elevated`}>
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div>
                    <h3 className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-indigo-500" />
                        <span>Atividades & Alertas</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">Vencimentos e liquidações</p>
                </div>

                <Link
                    href="/financeiro/lancamentos"
                    className="text-xs text-muted-foreground hover:text-foreground font-medium flex items-center gap-0.5"
                >
                    <span>Ver tudo</span>
                    <ChevronRight className="w-3 h-3" />
                </Link>
            </div>

            <div className="space-y-2.5">
                {/* Vencendo hoje / Atrasados */}
                {urgentPostings.map((posting) => (
                    <div
                        key={posting.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-rose-500/5 border border-rose-500/15"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-md bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0 font-bold text-xs">
                                <AlertCircle className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="font-semibold text-xs text-foreground truncate">{posting.title}</div>
                                <div className="text-[10px] text-rose-600 font-medium">
                                    {posting.due_date
                                        ? `Vence em ${format(parseISO(posting.due_date), "dd/MM")}`
                                        : "Vencimento urgente"}
                                </div>
                            </div>
                        </div>
                        <div className="text-right shrink-0 font-mono font-bold text-xs text-foreground tabular-nums">
                            {showBalances ? formatCurrency(posting.amount) : "••••"}
                        </div>
                    </div>
                ))}

                {/* Últimos pagamentos liquidados */}
                {latestPaidPostings.map((posting) => (
                    <div
                        key={posting.id}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-muted/30 border border-border"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-md bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 font-bold text-xs">
                                <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <div className="font-semibold text-xs text-foreground truncate">{posting.title}</div>
                                <div className="text-[10px] text-muted-foreground truncate">
                                    {posting.beneficiary || "Liquidado com sucesso"}
                                </div>
                            </div>
                        </div>
                        <div className="text-right shrink-0 font-mono font-semibold text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {showBalances ? formatCurrency(posting.amount) : "••••"}
                        </div>
                    </div>
                ))}

                {urgentPostings.length === 0 && latestPaidPostings.length === 0 && (
                    <div className="text-center py-6 text-xs text-muted-foreground">
                        Sem notificações pendentes no momento.
                    </div>
                )}
            </div>
        </div>
    );
}
