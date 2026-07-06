"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  DREBlock,
  DREBlockComparative,
  DREComparativeResponse,
  DRELineComparative,
  DRELineItem,
  DREResponse,
} from "@/types/finance";
import { ChevronDown, ChevronRight } from "lucide-react";

type DRETableProps =
  | { mode: "single"; singleData: DREResponse; comparativeData?: never }
  | { mode: "comparative"; comparativeData: DREComparativeResponse; singleData?: never };

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatValue = (value: number, displayMode: "currency" | "percent" = "currency") =>
  displayMode === "percent" ? `${value.toFixed(2)}%` : formatCurrency(value);

function SingleTable({ data }: { data: DREResponse }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(data.blocks.map((block) => [block.id, true]))
  );

  return (
    <div className="border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-sm dark:shadow-2xl relative">
        <div className="overflow-x-auto">
            <div className="min-w-[800px]">
                {/* Headers */}
                <div className="grid grid-cols-[1fr_150px] px-6 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505]">
                    <div className="text-xs font-medium text-slate-500 dark:text-white/40">Estrutura Contábil</div>
                    <div className="text-right text-xs font-medium text-slate-500 dark:text-white/40">Valor</div>
                </div>

                {/* Body */}
                <div className="py-2">
                    {data.blocks.map((block: DREBlock) => (
                        <div key={block.id} className="border-b border-slate-100 dark:border-white/[0.03] last:border-0 pb-2 mb-2">
                            {/* Block Header */}
                            <button
                                onClick={() => setExpanded((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                                className="w-full grid grid-cols-[1fr_150px] px-6 py-3 items-center transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.02] group"
                            >
                                <div className="flex items-center gap-3 text-sm min-w-0">
                                    <span className="text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:group-hover:text-white/70 transition-colors">
                                        {expanded[block.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                    </span>
                                    <span className="text-slate-900 dark:text-[#ededed] font-semibold">{block.label}</span>
                                </div>
                                <div className="text-right text-sm font-mono tabular-nums tracking-tight text-slate-900 dark:text-white/80 font-medium">
                                    {formatCurrency(block.result_value)}
                                </div>
                            </button>

                            {/* Expanded Items */}
                            {expanded[block.id] && (
                                <div className="bg-transparent mt-1">
                                    {block.items.map((item: DRELineItem) => (
                                        <div
                                            key={item.key}
                                            className={cn(
                                                "grid grid-cols-[1fr_150px] px-6 py-2.5 items-center transition-colors group hover:bg-slate-50 dark:hover:bg-white/[0.01]",
                                                item.is_result ? "mt-2 border-y border-slate-100 dark:border-white/[0.04] bg-slate-50/50 dark:bg-white/[0.02]" : "",
                                            )}
                                        >
                                            <div className={cn(
                                                "text-sm min-w-0",
                                                item.is_subitem ? "pl-12 text-slate-400 dark:text-white/40" : "pl-9 text-slate-600 dark:text-white/60",
                                                item.is_result && "text-slate-900 dark:text-[#ededed] font-medium pl-6"
                                            )}>
                                                {item.label}
                                            </div>
                                            <div className={cn(
                                                "text-right text-sm font-mono tabular-nums tracking-tight",
                                                item.is_deduction && "text-red-500 dark:text-red-400",
                                                !item.is_deduction && !item.is_result && "text-slate-600 dark:text-white/60",
                                                item.is_result && item.value > 0 && "text-emerald-600 dark:text-emerald-400 font-bold",
                                                item.is_result && item.value < 0 && "text-red-600 dark:text-red-400 font-bold",
                                                item.is_result && item.value === 0 && "text-slate-900 dark:text-white font-bold"
                                            )}>
                                                {formatValue(item.value, item.display_mode)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    </div>
  );
}

function ComparativeTable({ data }: { data: DREComparativeResponse }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(data.blocks.map((block) => [block.id, true]))
  );

  return (
    <div className="border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-sm dark:shadow-2xl relative">
        <div className="overflow-x-auto">
            <div className="min-w-max">
                {/* Headers */}
                <div className="grid grid-flow-col auto-cols-max items-center px-6 py-3 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505]">
                    <div className="w-72 text-xs font-medium text-slate-500 dark:text-white/40">Estrutura Contábil</div>
                    {data.period_labels.map((label) => (
                        <div key={label} className="w-32 text-right text-xs font-medium text-slate-500 dark:text-white/40">{label}</div>
                    ))}
                </div>

                {/* Body */}
                <div className="py-2">
                    {data.blocks.map((block: DREBlockComparative) => (
                        <div key={block.id} className="border-b border-slate-100 dark:border-white/[0.03] last:border-0 pb-2 mb-2">
                            {/* Block Header */}
                            <button
                                onClick={() => setExpanded((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                                className="w-full grid grid-flow-col auto-cols-max items-center px-6 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.02] group"
                            >
                                <div className="flex w-72 items-center gap-3 text-sm min-w-0">
                                    <span className="text-slate-400 dark:text-white/40 group-hover:text-slate-600 dark:group-hover:text-white/70 transition-colors">
                                        {expanded[block.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                    </span>
                                    <span className="text-slate-900 dark:text-[#ededed] font-semibold">{block.label}</span>
                                </div>
                                {block.result_months.map((col) => (
                                    <div key={col.period_label} className="w-32 text-right text-sm font-mono tabular-nums tracking-tight text-slate-900 dark:text-white/80 font-medium">
                                        {formatCurrency(col.value)}
                                    </div>
                                ))}
                            </button>

                            {/* Expanded Items */}
                            {expanded[block.id] && (
                                <div className="bg-transparent mt-1">
                                    {block.items.map((item: DRELineComparative) => (
                                        <div
                                            key={item.key}
                                            className={cn(
                                                "grid grid-flow-col auto-cols-max items-center px-6 py-2.5 transition-colors group hover:bg-slate-50 dark:hover:bg-white/[0.01]",
                                                item.is_result ? "mt-2 border-y border-slate-100 dark:border-white/[0.04] bg-slate-50/50 dark:bg-white/[0.02]" : "",
                                            )}
                                        >
                                            <div className={cn(
                                                "w-72 text-sm min-w-0",
                                                item.is_subitem ? "pl-12 text-slate-400 dark:text-white/40" : "pl-9 text-slate-600 dark:text-white/60",
                                                item.is_result && "text-slate-900 dark:text-[#ededed] font-medium pl-6"
                                            )}>
                                                {item.label}
                                            </div>
                                            {item.months.map((col) => (
                                                <div key={col.period_label} className={cn(
                                                    "w-32 text-right text-sm font-mono tabular-nums tracking-tight",
                                                    item.is_deduction && "text-red-500 dark:text-red-400",
                                                    !item.is_deduction && !item.is_result && "text-slate-600 dark:text-white/60",
                                                    item.is_result && col.value > 0 && "text-emerald-600 dark:text-emerald-400 font-bold",
                                                    item.is_result && col.value < 0 && "text-red-600 dark:text-red-400 font-bold",
                                                    item.is_result && col.value === 0 && "text-slate-900 dark:text-white font-bold"
                                                )}>
                                                    {formatValue(col.value, item.display_mode)}
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    </div>
  );
}

export function DRETable(props: DRETableProps) {
  if (props.mode === "single") {
    return <SingleTable data={props.singleData} />;
  }
  return <ComparativeTable data={props.comparativeData} />;
}
