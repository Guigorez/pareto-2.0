"use client";

import React from "react";
import { Scale, History } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatCurrency, cn } from "@/lib/utils";
import type { PatrimonioHistoryEntry, PatrimonioView } from "@/lib/finance/patrimonio";
import { ReconciliationStatus } from "./ConsolidatedPositionCard";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    own: PatrimonioView;
    animo: PatrimonioView;
    consolidated: PatrimonioView;
    history: PatrimonioHistoryEntry[];
    showBalances: boolean;
}

type Row = { label: string; own: number; animo: number; strong?: boolean; tone?: "assets" | "equity" | "diff" };

const equityValue = (view: PatrimonioView, key: string) => view.equityLines.find((l) => l.key === key)?.value ?? 0;

export function ConsolidatedPositionDetailsDialog({ isOpen, onClose, own, animo, consolidated, history, showBalances }: Props) {
    const fmt = (v: number) => (showBalances ? formatCurrency(v) : "••••");

    const rows: Row[] = [
        ...own.assets.map((a) => ({ label: a.label, own: a.value, animo: 0 })),
        ...animo.assets.map((a) => ({ label: a.label, own: 0, animo: a.value })),
        { label: "TOTAL DE ATIVOS ALOCADOS", own: own.totalAssets, animo: animo.totalAssets, strong: true, tone: "assets" },
        ...(consolidated.totalLiabilities > 0
            ? [{ label: "(−) Dívidas & Passivos", own: -own.totalLiabilities, animo: -animo.totalLiabilities }]
            : []),
        { label: "(+) Aportes brutos Angelo", own: equityValue(own, "aporte"), animo: equityValue(animo, "aporte") },
        { label: "(−) Capital devolvido ao caixa Novoon", own: 0, animo: equityValue(animo, "devolvido") },
        { label: "(+/−) Resultado operacional acumulado", own: equityValue(own, "lucro"), animo: equityValue(animo, "perdas") },
        { label: "PATRIMÔNIO LÍQUIDO ESPERADO", own: own.expectedEquity, animo: animo.expectedEquity, strong: true, tone: "equity" },
        { label: "DIFERENÇA DE CONCILIAÇÃO", own: own.reconciliationDiff, animo: animo.reconciliationDiff, strong: true, tone: "diff" },
    ];

    return (
        <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[760px] text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-bold font-display flex items-center gap-2">
                        <Scale className="size-4 text-primary" /> Balanço por Operação
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        Diferença = Ativos − Passivos − PL esperado. O capital devolvido pela AnimoShop já está nos ativos próprios e
                        não é somado de novo como aporte no consolidado.
                    </DialogDescription>
                </DialogHeader>

                <div className="max-h-[65vh] overflow-y-auto space-y-4 pr-1">
                    <div className="overflow-x-auto rounded-lg border border-border">
                        <table className="w-full text-[11px]">
                            <thead className="bg-muted/40 text-muted-foreground">
                                <tr>
                                    <th className="text-left font-semibold px-3 py-2">Rubrica</th>
                                    <th className="text-right font-semibold px-3 py-2">Própria</th>
                                    <th className="text-right font-semibold px-3 py-2">AnimoShop</th>
                                    <th className="text-right font-semibold px-3 py-2">Consolidado</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => {
                                    const total = r.own + r.animo;
                                    return (
                                        <tr
                                            key={r.label}
                                            className={cn(
                                                "border-t border-border",
                                                r.strong && "font-bold bg-muted/20",
                                                r.tone === "diff" && "bg-primary/5",
                                            )}
                                        >
                                            <td className="px-3 py-1.5">{r.label}</td>
                                            {[r.own, r.animo, total].map((v, i) => (
                                                <td
                                                    key={i}
                                                    className={cn(
                                                        "px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap",
                                                        v < 0 && "text-rose-600 dark:text-rose-400",
                                                        r.tone === "assets" && "text-emerald-600 dark:text-emerald-400",
                                                    )}
                                                >
                                                    {r.tone === "diff" && v > 0 ? "+" : ""}
                                                    {fmt(v)}
                                                </td>
                                            ))}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[own, animo, consolidated].map((v) => (
                            <ReconciliationStatus key={v.scope} diff={v.reconciliationDiff} showBalances={showBalances} />
                        ))}
                    </div>

                    <div className="space-y-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <History className="size-3.5" /> Histórico de alterações manuais
                        </h4>
                        {history.length === 0 ? (
                            <p className="text-[11px] text-muted-foreground">Nenhuma alteração registrada neste navegador.</p>
                        ) : (
                            <ul className="space-y-1.5">
                                {history.slice(0, 20).map((h) => (
                                    <li key={h.at} className="rounded-lg border border-border p-2 text-[10px]">
                                        <div className="flex justify-between text-muted-foreground mb-1">
                                            <span className="font-semibold uppercase">
                                                {h.source === "animoshop" ? "Carteira AnimoShop" : "Indicadores"}
                                            </span>
                                            <span>{new Date(h.at).toLocaleString("pt-BR")}</span>
                                        </div>
                                        {h.changes.map((c) => (
                                            <div key={c.field} className="flex justify-between gap-2">
                                                <span className="truncate">{c.field}</span>
                                                <span className="font-mono whitespace-nowrap">
                                                    {c.from === null ? "—" : fmt(c.from)} → {c.to === null ? "—" : fmt(c.to)}
                                                </span>
                                            </div>
                                        ))}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
