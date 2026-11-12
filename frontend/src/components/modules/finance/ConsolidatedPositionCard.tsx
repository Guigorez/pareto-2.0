"use client";

import { BareButton } from "@/components/ui/button"
import React, { useState } from "react";
import { Layers, ChevronRight, ChevronDown, Scale, CheckCircle2, AlertTriangle, TrendingUp, Pencil } from "lucide-react";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, cn } from "@/lib/utils";
import {
    PATRIMONIO_SCOPE_LABELS,
    type PatrimonioLine,
    type PatrimonioView,
} from "@/lib/finance/patrimonio";

const DOT_CLASS: Record<PatrimonioLine["color"], string> = {
    blue: "bg-blue-500",
    cyan: "bg-sky-500",
    amber: "bg-amber-500",
    emerald: "bg-emerald-500",
    purple: "bg-indigo-500",
    rose: "bg-rose-500",
    neutral: "bg-muted-foreground",
};

const SUBTITLES: Record<PatrimonioView["scope"], string> = {
    propria: "Ativos do CNPJ Novoon vs. capital aportado e resultado acumulado",
    animoshop: "Carteira da Novoon detida na AnimoShop (estoque + crédito intercompany)",
    consolidado: "Soma das operações Própria e AnimoShop, sem duplicar capital devolvido",
};

interface ConsolidatedPositionCardProps {
    view: PatrimonioView;
    showBalances: boolean;
    onOpenDetails?: () => void;
    onEdit?: () => void;
    className?: string;
}

export function ReconciliationStatus({ diff, showBalances }: { diff: number; showBalances: boolean }) {
    const balanced = Math.abs(diff) < 1;
    const Icon = balanced ? CheckCircle2 : diff < 0 ? AlertTriangle : TrendingUp;
    return (
        <div
            className={cn(
                "flex items-start gap-2 p-2.5 rounded-lg border text-[11px]",
                balanced
                    ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                    : diff < 0
                    ? "bg-rose-500/5 border-rose-500/20 text-rose-700 dark:text-rose-400"
                    : "bg-indigo-500/5 border-indigo-500/20 text-indigo-700 dark:text-indigo-400",
            )}
        >
            <Icon className="size-3.5 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-2 font-bold">
                    <span>Diferença de conciliação</span>
                    <span className="font-mono tabular-nums">
                        {showBalances ? `${diff > 0 ? "+" : ""}${formatCurrency(diff)}` : "••••"}
                    </span>
                </div>
                <p className="text-[10px] opacity-80 mt-0.5">
                    {balanced
                        ? "100% conciliado: cada real do capital está localizado."
                        : diff < 0
                        ? "Ativos abaixo do PL esperado: há capital não localizado."
                        : "Ativos acima do PL esperado: sobra a explicar."}
                </p>
            </div>
        </div>
    );
}

function LineRow({ line, max, showBalances, expandable }: { line: PatrimonioLine; max: number; showBalances: boolean; expandable: boolean }) {
    const [open, setOpen] = useState(false);
    const hasChildren = expandable && !!line.children?.length;
    return (
        <div>
            <BareButton
                type="button"
                disabled={!hasChildren}
                onClick={() => setOpen((o) => !o)}
                aria-expanded={hasChildren ? open : undefined}
                className={cn(
                    "w-full flex justify-between gap-2 text-[11px] mb-1 text-muted-foreground text-left",
                    hasChildren && "cursor-pointer hover:text-foreground",
                )}
            >
                <span className="flex items-center gap-1.5 min-w-0">
                    <span className={cn("size-2 rounded-full shrink-0", DOT_CLASS[line.color])} />
                    <span className="truncate">{line.label}</span>
                    {line.hint && (
                        <Badge variant="secondary" size="xs" className="shrink-0">
                            {line.hint}
                        </Badge>
                    )}
                    {hasChildren && (open ? <ChevronDown className="size-3 shrink-0" /> : <ChevronRight className="size-3 shrink-0" />)}
                </span>
                <span className="font-mono font-semibold text-foreground tabular-nums shrink-0">
                    {showBalances ? formatCurrency(line.value) : "••••"}
                </span>
            </BareButton>
            <ProgressBar value={Math.max(line.value, 0)} max={max} color={line.color} />
            {hasChildren && open && (
                <div className="mt-1.5 ml-3.5 pl-2 border-l border-border space-y-1">
                    {line.children!.map((c) => (
                        <div key={c.label} className="flex justify-between text-[10px] text-muted-foreground">
                            <span>{c.label}</span>
                            <span className="font-mono tabular-nums">{showBalances ? formatCurrency(c.value) : "••••"}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export function ConsolidatedPositionCard({ view, showBalances, onOpenDetails, onEdit, className }: ConsolidatedPositionCardProps) {
    const max = view.totalAssets || 1;
    const netEquity = view.totalAssets - view.totalLiabilities;

    return (
        <div className={cn("card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs space-y-4", className)}>
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                        <Layers className="size-4 text-indigo-500 shrink-0" />
                        <span className="truncate">{PATRIMONIO_SCOPE_LABELS[view.scope]}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{SUBTITLES[view.scope]}</p>
                </div>
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Patrimônio líquido</span>
                    <span className="text-sm font-bold text-foreground font-mono tabular-nums">
                        {showBalances ? formatCurrency(netEquity) : "••••"}
                    </span>
                    {onOpenDetails && (
                        <BareButton
                            type="button"
                            onClick={onOpenDetails}
                            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer font-medium flex items-center gap-0.5 mt-0.5"
                        >
                            <span>Ver detalhes</span>
                            <ChevronRight className="size-3" />
                        </BareButton>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-xs">
                <div>
                    <span className="text-[11px] text-muted-foreground block">Total de ativos</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 text-xs tabular-nums">
                        {showBalances ? formatCurrency(view.totalAssets) : "••••"}
                    </span>
                </div>
                <div>
                    <span className="text-[11px] text-muted-foreground block">Dívidas & passivos</span>
                    <span className={cn("font-mono font-semibold text-xs tabular-nums", view.totalLiabilities > 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground")}>
                        {showBalances ? (view.totalLiabilities > 0 ? `- ${formatCurrency(view.totalLiabilities)}` : "R$ 0,00 (100% capital próprio)") : "••••"}
                    </span>
                </div>
            </div>

            <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    <span>1. Ativos alocados</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {showBalances ? formatCurrency(view.totalAssets) : "••••"}
                    </span>
                </div>
                <div className="space-y-2.5">
                    {view.assets.map((line) => (
                        <LineRow key={line.key} line={line} max={max} showBalances={showBalances} expandable />
                    ))}
                </div>
            </div>

            {view.liabilities.length > 0 && (
                <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        <span>2. Dívidas & financiamentos</span>
                        <span className="font-mono font-semibold tabular-nums">{showBalances ? `- ${formatCurrency(view.totalLiabilities)}` : "••••"}</span>
                    </div>
                    {view.liabilities.map((l) => (
                        <div key={l.key} className="flex justify-between text-[11px] text-muted-foreground">
                            <span>{l.label}</span>
                            <span className="font-mono text-rose-600 dark:text-rose-400 tabular-nums">{showBalances ? `- ${formatCurrency(l.value)}` : "••••"}</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                    <span className="flex items-center gap-1.5">
                        <Scale className="size-3.5" /> {view.liabilities.length > 0 ? "3" : "2"}. Conciliação histórica
                    </span>
                    {onEdit && (
                        <BareButton
                            type="button"
                            onClick={onEdit}
                            className="text-[11px] font-medium text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
                        >
                            <Pencil className="size-3" /> Ajustar
                        </BareButton>
                    )}
                </div>
                <div className="space-y-1 text-[11px]">
                    {view.equityLines.map((l) => (
                        <div key={l.key} className="flex justify-between text-muted-foreground">
                            <span>{l.label}</span>
                            <span className={cn("font-mono tabular-nums", l.value < 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground")}>
                                {showBalances ? formatCurrency(l.value) : "••••"}
                            </span>
                        </div>
                    ))}
                    <div className="flex justify-between pt-1 border-t border-zinc-200/60 dark:border-zinc-800/60 font-semibold text-foreground">
                        <span>(=) PL Esperado</span>
                        <span className="font-mono tabular-nums">{showBalances ? formatCurrency(view.expectedEquity) : "••••"}</span>
                    </div>
                </div>
                <ReconciliationStatus diff={view.reconciliationDiff} showBalances={showBalances} />
            </div>
        </div>
    );
}
