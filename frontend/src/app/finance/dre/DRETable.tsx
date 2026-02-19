"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, TrendingDown, TrendingUp, Minus, Calculator } from "lucide-react";
import { useState } from "react";
import { DRE_MOCK_DATA } from "./mock-data";

export function DRETable() {
    const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({
        "revenue": true,
        "cogs": true,
        "variable": true,
        "fixed": true,
        "financial": true
    });

    const toggleBlock = (blockId: string) => {
        setExpandedBlocks(prev => ({
            ...prev,
            [blockId]: !prev[blockId]
        }));
    };

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    const formatPercent = (value: number, total: number) => {
        if (total === 0) return "0%";
        return ((value / total) * 100).toFixed(1) + "%";
    };

    return (
        <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 py-4">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
                        <Calculator size={16} />
                        Detalhamento Contábil
                    </CardTitle>
                    <div className="text-xs text-slate-500 font-mono bg-slate-200 dark:bg-slate-800 px-2 py-1 rounded">
                        COMPETÊNCIA: {DRE_MOCK_DATA.period}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <div className="w-full text-sm">
                    {/* Header Row */}
                    <div className="flex items-center border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">
                        <div className="flex-1">Descrição</div>
                        <div className="w-32 text-right">Valor</div>
                        <div className="w-24 text-right">Análise Vert.</div>
                    </div>

                    {/* Blocks */}
                    {DRE_MOCK_DATA.blocks.map((block) => (
                        <div key={block.id} className="border-b border-slate-100 dark:border-slate-800 last:border-0">
                            {/* Block Header */}
                            <div
                                onClick={() => toggleBlock(block.id)}
                                className="flex items-center py-4 px-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group"
                            >
                                <div className="flex-1 flex items-center gap-2">
                                    <div className={cn("p-1 rounded-md transition-colors", expandedBlocks[block.id] ? "bg-slate-200 dark:bg-slate-700" : "group-hover:bg-slate-100 dark:group-hover:bg-slate-800")}>
                                        {expandedBlocks[block.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </div>
                                    <span className={cn("font-bold text-sm tracking-tight", block.color)}>
                                        {block.label}
                                    </span>
                                </div>
                                <div className={cn("w-32 text-right font-bold text-sm",
                                    block.total < 0 ? "text-rose-600" : "text-slate-900 dark:text-white"
                                )}>
                                    {formatCurrency(block.total)}
                                </div>
                                <div className="w-24 text-right text-xs text-slate-400 font-mono">
                                    {formatPercent(Math.abs(block.total), DRE_MOCK_DATA.grossRevenue)}
                                </div>
                            </div>

                            {/* Block Items */}
                            {expandedBlocks[block.id] && (
                                <div className="bg-slate-50/30 dark:bg-slate-900/30 pb-2 animate-in slide-in-from-top-2 duration-200">
                                    {block.items.map((item, index) => {
                                        const isResult = item.type === "result" || item.type === "final_result";
                                        const isSubitem = item.type === "subitem";
                                        const isDeduction = item.type === "deduction" || item.type === "total_deduction";

                                        return (
                                            <div
                                                key={index}
                                                className={cn(
                                                    "flex items-center py-2 px-4 hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors",
                                                    isResult ? "bg-white dark:bg-slate-800 border-y border-slate-100 dark:border-slate-700 my-1 font-semibold" : "",
                                                    item.type === "final_result" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-md transform scale-[1.01] rounded-lg mx-2 my-2 border-none" : ""
                                                )}
                                            >
                                                <div className={cn(
                                                    "flex-1 flex items-center gap-2",
                                                    isSubitem ? "pl-12 text-slate-500" : "pl-9",
                                                    isResult ? "text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"
                                                )}>
                                                    <span>{item.label}</span>
                                                </div>
                                                <div className={cn(
                                                    "w-32 text-right text-sm tabular-nums",
                                                    isDeduction ? "text-rose-500" :
                                                        (isResult && item.value > 0) ? "text-emerald-600" :
                                                            (isResult && item.value < 0) ? "text-rose-600" :
                                                                "text-slate-700 dark:text-slate-300"
                                                )}>
                                                    {formatCurrency(item.value)}
                                                </div>
                                                <div className="w-24 text-right text-xs text-slate-400 font-mono">
                                                    {isResult && formatPercent(Math.abs(item.value), DRE_MOCK_DATA.grossRevenue)}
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
