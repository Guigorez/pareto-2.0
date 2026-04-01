"use client";

import { useState } from "react";
import { DRETable } from "./DRETable";
import { DREWaterfall } from "./DREWaterfall";
import { useDRE, useDREComparative } from "@/hooks/use-dre";
import { DREResponse, DREComparativeResponse } from "@/types/finance";
import { Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const MONTHS = [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1; // 1-indexed

type TaxesMode = "auto" | "estimated" | "actual";

const TAXES_MODE_LABELS: Record<TaxesMode, string> = {
    auto: "Auto",
    estimated: "Previsto",
    actual: "Real",
};

export default function DREPage() {
    const [mode, setMode] = useState<"single" | "comparative">("single");
    const [year, setYear] = useState(CURRENT_YEAR);
    const [month, setMonth] = useState(CURRENT_MONTH);
    const [monthStart, setMonthStart] = useState(1);
    const [monthEnd, setMonthEnd] = useState(CURRENT_MONTH);
    const [taxesMode, setTaxesMode] = useState<TaxesMode>("auto");

    const singleQuery = useDRE(year, month, mode === "single", taxesMode);
    const comparativeQuery = useDREComparative(year, monthStart, monthEnd, mode === "comparative", taxesMode);

    const isLoading = mode === "single" ? singleQuery.isLoading : comparativeQuery.isLoading;
    const isError = mode === "single" ? singleQuery.isError : comparativeQuery.isError;

    const singleData: DREResponse | undefined = singleQuery.data;
    const comparativeData: DREComparativeResponse | undefined = comparativeQuery.data;

    const periodLabel =
        mode === "single"
            ? singleData?.period_label ?? `${MONTHS[month - 1]} ${year}`
            : comparativeData
            ? `${comparativeData.period_labels[0]} — ${comparativeData.period_labels[comparativeData.period_labels.length - 1]}`
            : `Jan — ${MONTHS[monthEnd - 1]} ${year}`;

    // Show what taxes_mode is actually active (from API response, if available)
    const activeTaxesMode = mode === "single" && singleData
        ? singleData.taxes_mode
        : null;

    const yearOptions = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);

    return (
        <div className="space-y-6 animate-in fade-in duration-500 px-[10%] py-8">
            {/* Page Header */}
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        Demonstração do Resultado
                    </h1>
                </div>
                <p className="text-slate-500 text-sm">
                    Análise vertical do resultado financeiro. Competência:{" "}
                    <strong>{periodLabel}</strong>.
                    {activeTaxesMode && (
                        <span className={cn(
                            "ml-2 text-xs font-medium px-2 py-0.5 rounded-full",
                            activeTaxesMode === "actual"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                        )}>
                            Base {activeTaxesMode === "actual" ? "Real" : activeTaxesMode === "estimated" ? "Prevista" : "Automática"}
                        </span>
                    )}
                </p>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-3">
                {/* Mode Toggle */}
                <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-lg flex text-xs font-semibold">
                    <button
                        onClick={() => setMode("single")}
                        className={cn(
                            "px-3 py-1.5 rounded-md transition-all",
                            mode === "single"
                                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        Mês único
                    </button>
                    <button
                        onClick={() => setMode("comparative")}
                        className={cn(
                            "px-3 py-1.5 rounded-md transition-all",
                            mode === "comparative"
                                ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-900"
                        )}
                    >
                        Comparativo
                    </button>
                </div>

                {/* Year Picker */}
                <select
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs py-1.5 px-3 outline-none focus:border-[#13ec5b]"
                >
                    {yearOptions.map((y) => (
                        <option key={y} value={y}>{y}</option>
                    ))}
                </select>

                {/* Month picker (single mode) */}
                {mode === "single" && (
                    <select
                        value={month}
                        onChange={(e) => setMonth(Number(e.target.value))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs py-1.5 px-3 outline-none focus:border-[#13ec5b]"
                    >
                        {MONTHS.map((m, i) => (
                            <option key={i + 1} value={i + 1}>{m}</option>
                        ))}
                    </select>
                )}

                {/* Month range pickers (comparative mode) */}
                {mode === "comparative" && (
                    <>
                        <select
                            value={monthStart}
                            onChange={(e) => {
                                const v = Number(e.target.value);
                                setMonthStart(v);
                                if (v > monthEnd) setMonthEnd(v);
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs py-1.5 px-3 outline-none focus:border-[#13ec5b]"
                        >
                            {MONTHS.map((m, i) => (
                                <option key={i + 1} value={i + 1}>{m}</option>
                            ))}
                        </select>
                        <span className="text-slate-400 text-xs">até</span>
                        <select
                            value={monthEnd}
                            onChange={(e) => {
                                const v = Number(e.target.value);
                                setMonthEnd(v);
                                if (v < monthStart) setMonthStart(v);
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs py-1.5 px-3 outline-none focus:border-[#13ec5b]"
                        >
                            {MONTHS.map((m, i) => (
                                <option key={i + 1} value={i + 1}>{m}</option>
                            ))}
                        </select>
                    </>
                )}

                {/* Taxes Mode Toggle */}
                <div className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-slate-400">Base de cálculo:</span>
                    <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-lg flex text-xs font-semibold">
                        {(["auto", "estimated", "actual"] as TaxesMode[]).map((m) => (
                            <button
                                key={m}
                                onClick={() => setTaxesMode(m)}
                                className={cn(
                                    "px-3 py-1.5 rounded-md transition-all",
                                    taxesMode === m
                                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900"
                                )}
                            >
                                {TAXES_MODE_LABELS[m]}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Loading State */}
            {isLoading && (
                <div className="flex items-center justify-center h-64 text-slate-400">
                    <Loader2 className="animate-spin mr-2" size={20} />
                    <span className="text-sm">Carregando DRE...</span>
                </div>
            )}

            {/* Error State */}
            {isError && !isLoading && (
                <div className="flex items-center justify-center h-32 text-rose-500 gap-2">
                    <AlertCircle size={18} />
                    <span className="text-sm">Erro ao carregar dados. Verifique o backend.</span>
                </div>
            )}

            {/* Content */}
            {!isLoading && !isError && (
                <>
                    {/* Waterfall Chart — only for single month (needs a flat number series) */}
                    {mode === "single" && singleData && (
                        <div className="h-[700px]">
                            <DREWaterfall data={singleData} />
                        </div>
                    )}

                    {/* DRE Table */}
                    <div className="space-y-6">
                        {mode === "single" && singleData && (
                            <DRETable mode="single" singleData={singleData} />
                        )}
                        {mode === "comparative" && comparativeData && (
                            <DRETable mode="comparative" comparativeData={comparativeData} />
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
