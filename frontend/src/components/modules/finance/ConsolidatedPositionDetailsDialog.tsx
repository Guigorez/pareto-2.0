"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
            <DialogContent className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl sm:max-w-3xl text-foreground">
                <DialogHeader>
                    <DialogTitle className="text-base font-semibold flex items-center gap-2">
                        <Scale className="size-4 text-indigo-500" /> Balanço por Operação
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                        Diferença = Ativos − Passivos − PL esperado. O capital devolvido pela AnimoShop já está nos ativos próprios e
                        não é somado de novo como aporte no consolidado.
                    </DialogDescription>
                </DialogHeader>

                <div className="max-h-[65vh] overflow-y-auto space-y-4 pr-1">
                    <div className="overflow-x-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                        <Table className="w-full text-[11px]">
                            <TableHeader className="bg-zinc-50/70 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800/80">
                                <TableRow>
                                    <TableHead className="text-left font-medium px-3 py-2.5">Rubrica</TableHead>
                                    <TableHead className="text-right font-medium px-3 py-2.5">Própria</TableHead>
                                    <TableHead className="text-right font-medium px-3 py-2.5">AnimoShop</TableHead>
                                    <TableHead className="text-right font-medium px-3 py-2.5">Consolidado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((r) => {
                                    const total = r.own + r.animo;
                                    return (
                                        <TableRow
                                            key={r.label}
                                            className={cn(
                                                "border-t border-zinc-200/60 dark:border-zinc-800/60",
                                                r.strong && "font-semibold bg-zinc-50/60 dark:bg-[#18181b]",
                                                r.tone === "diff" && "bg-indigo-500/5",
                                            )}
                                        >
                                            <TableCell className="px-3 py-1.5">{r.label}</TableCell>
                                            {[r.own, r.animo, total].map((v, i) => (
                                                <TableCell
                                                    key={i}
                                                    className={cn(
                                                        "px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap",
                                                        v < 0 && "text-rose-600 dark:text-rose-400",
                                                        r.tone === "assets" && "text-emerald-600 dark:text-emerald-400",
                                                    )}
                                                >
                                                    {r.tone === "diff" && v > 0 ? "+" : ""}
                                                    {fmt(v)}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[own, animo, consolidated].map((v) => (
                            <ReconciliationStatus key={v.scope} diff={v.reconciliationDiff} showBalances={showBalances} />
                        ))}
                    </div>

                    <div className="space-y-2">
                        <h4 className="text-xs font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                            <History className="size-3.5" /> Histórico de alterações manuais
                        </h4>
                        {history.length === 0 ? (
                            <p className="text-[11px] text-muted-foreground">Nenhuma alteração registrada neste navegador.</p>
                        ) : (
                            <ul className="space-y-1.5">
                                {history.slice(0, 20).map((h) => (
                                    <li key={h.at} className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b] p-2.5 text-[10px]">
                                        <div className="flex justify-between text-muted-foreground mb-1">
                                            <span className="font-semibold">
                                                {h.source === "animoshop" ? "Carteira AnimoShop" : "Indicadores"}
                                            </span>
                                            <span className="font-mono tabular-nums">{new Date(h.at).toLocaleString("pt-BR")}</span>
                                        </div>
                                        {h.changes.map((c) => (
                                            <div key={c.field} className="flex justify-between gap-2">
                                                <span className="truncate">{c.field}</span>
                                                <span className="font-mono tabular-nums whitespace-nowrap">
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
