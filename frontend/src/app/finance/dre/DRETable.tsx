"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, Calculator } from "lucide-react";
import { useState } from "react";
import {
    DREResponse,
    DREComparativeResponse,
    DREBlock,
    DRELineItem,
    DREBlockComparative,
    DRELineComparative,
} from "@/types/finance";

// ─── Props ────────────────────────────────────────────────────────────────────

type DRETableProps =
    | { mode: "single"; singleData: DREResponse; comparativeData?: never }
    | { mode: "comparative"; comparativeData: DREComparativeResponse; singleData?: never };

// ─── Formatting helpers ───────────────────────────────────────────────────────

const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatValue = (
    value: number,
    displayMode: "currency" | "percent" = "currency",
) => {
    if (displayMode === "percent") {
        return `${value.toFixed(2)}%`;
    }
    return formatCurrency(value);
};

const formatPercent = (pct: number | null) => {
    if (pct == null) return "—";
    return pct.toFixed(1) + "%";
};

// ─── Block color by id ────────────────────────────────────────────────────────

const BLOCK_COLOR: Record<string, string> = {
    revenue: "text-emerald-600",
    cogs: "text-blue-600",
    variable: "text-amber-600",
    fixed: "text-slate-600",
    financial: "text-rose-600",
};

// ─── Single-month table ───────────────────────────────────────────────────────

function SingleTable({ data }: { data: DREResponse }) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>(
        Object.fromEntries(data.blocks.map((b) => [b.id, true]))
    );

    const toggle = (id: string) =>
        setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

    return (
        <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 py-4">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                        <Calculator size={16} />
                        Detalhamento Contábil
                    </CardTitle>
                    <div className="text-xs text-slate-500 font-mono bg-slate-200 dark:bg-slate-800 px-2 py-1 rounded">
                        COMPETÊNCIA: {data.period_label.toUpperCase()}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <div className="w-full text-sm">
                    {/* Header row */}
                    <div className="flex items-center border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                        <div className="flex-1">Descrição</div>
                        <div className="w-36 text-right">Valor</div>
                        <div className="w-24 text-right">% Rec. Bruta</div>
                    </div>

                    {data.blocks.map((block: DREBlock) => (
                        <div key={block.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                            {/* Block header */}
                            <div
                                onClick={() => toggle(block.id)}
                                className="flex items-center py-4 px-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                            >
                                <div className="flex-1 flex items-center gap-2">
                                    <div className={cn("p-1 rounded-md transition-colors", expanded[block.id] ? "bg-slate-200 dark:bg-slate-700" : "group-hover:bg-slate-100 dark:group-hover:bg-slate-800")}>
                                        {expanded[block.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </div>
                                    <span className={cn("font-bold text-sm tracking-tight", BLOCK_COLOR[block.id] ?? "text-slate-700")}>
                                        {block.label}
                                    </span>
                                </div>
                                <div className={cn("w-36 text-right font-bold text-sm",
                                    block.result_value < 0 ? "text-rose-600" : "text-slate-900 dark:text-white"
                                )}>
                                    {formatCurrency(block.result_value)}
                                </div>
                                <div className="w-24 text-right text-xs text-slate-400 font-mono">
                                    {formatPercent(block.pct_gross)}
                                </div>
                            </div>

                            {/* Block items */}
                            {expanded[block.id] && (
                                <div className="bg-slate-50/30 dark:bg-slate-900/30 pb-2 animate-in slide-in-from-top-2 duration-200">
                                    {block.items.map((item: DRELineItem) => {
                                        const isResult = item.is_result;
                                        return (
                                            <div
                                                key={item.key}
                                                className={cn(
                                                    "flex items-center py-2 px-4 hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors",
                                                    isResult
                                                        ? "bg-white dark:bg-slate-800 border-y border-slate-100 dark:border-slate-700 my-1 font-semibold"
                                                        : ""
                                                )}
                                            >
                                                <div className={cn(
                                                    "flex-1 flex items-center gap-2",
                                                    item.is_subitem ? "pl-12 text-slate-500" : "pl-9",
                                                    isResult
                                                        ? "text-slate-900 dark:text-white"
                                                        : "text-slate-600 dark:text-slate-400"
                                                )}>
                                                    <span>{item.label}</span>
                                                </div>
                                                <div className={cn(
                                                    "w-36 text-right text-sm tabular-nums",
                                                    item.is_deduction ? "text-rose-500" :
                                                        (isResult && item.value > 0) ? "text-emerald-600" :
                                                            (isResult && item.value < 0) ? "text-rose-600" :
                                                                "text-slate-700 dark:text-slate-300"
                                                )}>
                                                    {formatValue(item.value, item.display_mode)}
                                                </div>
                                                <div className="w-24 text-right text-xs text-slate-400 font-mono">
                                                    {isResult ? formatPercent(item.pct_gross) : ""}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

// ─── Comparative table ────────────────────────────────────────────────────────

function ComparativeTable({ data }: { data: DREComparativeResponse }) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>(
        Object.fromEntries(data.blocks.map((b) => [b.id, true]))
    );

    const toggle = (id: string) =>
        setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

    const colWidth = "w-28";

    return (
        <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 py-4">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                        <Calculator size={16} />
                        Detalhamento Comparativo
                    </CardTitle>
                    <div className="text-xs text-slate-500 font-mono bg-slate-200 dark:bg-slate-800 px-2 py-1 rounded">
                        {data.period_labels[0]?.toUpperCase()} — {data.period_labels[data.period_labels.length - 1]?.toUpperCase()}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
                <div className="min-w-max text-sm">
                    {/* Header row */}
                    <div className="flex items-center border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                        <div className="w-64 shrink-0">Descrição</div>
                        {data.period_labels.map((lbl) => (
                            <div key={lbl} className={cn(colWidth, "text-right shrink-0")}>{lbl}</div>
                        ))}
                    </div>

                    {data.blocks.map((block: DREBlockComparative) => (
                        <div key={block.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                            {/* Block header — shows result_months totals */}
                            <div
                                onClick={() => toggle(block.id)}
                                className="flex items-center py-4 px-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                            >
                                <div className="w-64 shrink-0 flex items-center gap-2">
                                    <div className={cn("p-1 rounded-md transition-colors", expanded[block.id] ? "bg-slate-200 dark:bg-slate-700" : "group-hover:bg-slate-100 dark:group-hover:bg-slate-800")}>
                                        {expanded[block.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </div>
                                    <span className={cn("font-bold text-sm tracking-tight", BLOCK_COLOR[block.id] ?? "text-slate-700")}>
                                        {block.label}
                                    </span>
                                </div>
                                {block.result_months.map((col) => (
                                    <div
                                        key={col.period_label}
                                        className={cn(
                                            colWidth,
                                            "text-right font-bold text-sm tabular-nums shrink-0",
                                            col.value < 0 ? "text-rose-600" : "text-slate-900 dark:text-white"
                                        )}
                                    >
                                        {formatCurrency(col.value)}
                                    </div>
                                ))}
                            </div>

                            {/* Block items */}
                            {expanded[block.id] && (
                                <div className="bg-slate-50/30 dark:bg-slate-900/30 pb-2 animate-in slide-in-from-top-2 duration-200">
                                    {block.items.map((item: DRELineComparative) => {
                                        const isResult = item.is_result;
                                        return (
                                            <div
                                                key={item.key}
                                                className={cn(
                                                    "flex items-center py-2 px-4 hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors",
                                                    isResult
                                                        ? "bg-white dark:bg-slate-800 border-y border-slate-100 dark:border-slate-700 my-1 font-semibold"
                                                        : ""
                                                )}
                                            >
                                                <div className={cn(
                                                    "w-64 shrink-0 flex items-center gap-2",
                                                    item.is_subitem ? "pl-12 text-slate-500" : "pl-9",
                                                    isResult
                                                        ? "text-slate-900 dark:text-white"
                                                        : "text-slate-600 dark:text-slate-400"
                                                )}>
                                                    <span>{item.label}</span>
                                                </div>
                                                {item.months.map((col) => (
                                                    <div
                                                        key={col.period_label}
                                                        className={cn(
                                                            colWidth,
                                                            "text-right text-sm tabular-nums shrink-0",
                                                            item.is_deduction ? "text-rose-500" :
                                                                (isResult && col.value > 0) ? "text-emerald-600" :
                                                                    (isResult && col.value < 0) ? "text-rose-600" :
                                                                        "text-slate-700 dark:text-slate-300"
                                                        )}
                                                    >
                                                        {formatValue(col.value, item.display_mode)}
                                                    </div>
                                                ))}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

// ─── Export ───────────────────────────────────────────────────────────────────

export function DRETable(props: DRETableProps) {
    if (props.mode === "single") {
        return <SingleTable data={props.singleData} />;
    }
    return <ComparativeTable data={props.comparativeData} />;
}
