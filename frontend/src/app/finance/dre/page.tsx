"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Loader2, Calendar, ChevronDown } from "lucide-react";

import { DRETable } from "./DRETable";
import { useDRE, useDREComparative } from "@/hooks/use-dre";
import { DREComparativeResponse, DREResponse } from "@/types/finance";
import { cn } from "@/lib/utils";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;

type TaxesMode = "auto" | "estimated" | "actual";

const TAXES_MODE_LABELS: Record<TaxesMode, string> = {
  auto: "Auto",
  estimated: "Previsto",
  actual: "Real",
};

export default function DREPage() {
  const searchParams = useSearchParams();
  const startDateParam = searchParams.get("start_date") || undefined;
  const endDateParam = searchParams.get("end_date") || undefined;

  const [mode, setMode] = useState<"single" | "comparative">("single");
  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(CURRENT_MONTH);
  const [monthStart, setMonthStart] = useState(1);
  const [monthEnd, setMonthEnd] = useState(CURRENT_MONTH);
  const [taxesMode, setTaxesMode] = useState<TaxesMode>("auto");

  const singleQuery = useDRE(
    {
      year: startDateParam ? undefined : year,
      month: startDateParam ? undefined : month,
      startDate: startDateParam,
      endDate: endDateParam,
    },
    mode === "single",
    taxesMode
  );
  const comparativeQuery = useDREComparative(year, monthStart, monthEnd, mode === "comparative", taxesMode);

  const isLoading = mode === "single" ? singleQuery.isLoading : comparativeQuery.isLoading;
  const isError = mode === "single" ? singleQuery.isError : comparativeQuery.isError;

  const singleData: DREResponse | undefined = singleQuery.data;
  const comparativeData: DREComparativeResponse | undefined = comparativeQuery.data;

  const periodLabel =
    mode === "single"
      ? singleData?.period_label ?? (startDateParam ? "Período personalizado" : `${MONTHS[month - 1]} ${year}`)
      : comparativeData
        ? `${comparativeData.period_labels[0]} - ${comparativeData.period_labels[comparativeData.period_labels.length - 1]}`
        : `Jan - ${MONTHS[monthEnd - 1]} ${year}`;

  const activeTaxesMode = mode === "single" && singleData ? singleData.taxes_mode : taxesMode;
  const yearOptions = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);

  return (
    <div className="min-h-full bg-slate-50 dark:bg-[#000000] px-4 md:px-[6%] py-8 font-sans text-slate-900 dark:text-[#ededed] selection:bg-[#0070f3]/30">
      <div className="mx-auto max-w-7xl space-y-8">
        
        {/* Header Vercel Style */}
        <div className="border-b border-slate-200 dark:border-white/10 pb-6">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-[#ededed]">Demonstração do Resultado</h1>
            <p className="mt-2 text-slate-500 dark:text-white/50 text-sm">Visão gerencial da competência {periodLabel}, com estrutura contábil consolidada.</p>
        </div>

        {/* Control Bar (Classic Ledger Style) */}
        <div className="px-6 py-4 border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] flex flex-wrap items-start md:items-center justify-between gap-4 shadow-sm dark:shadow-2xl">
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                
                {/* Single / Comparative Toggle */}
                <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-lg border border-slate-200/50 dark:border-white/5">
                    <button 
                        onClick={() => setMode("single")}
                        className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors", mode === "single" ? "bg-white text-slate-900 shadow-sm border border-slate-200/50 dark:border-transparent dark:bg-white/10 dark:text-white" : "text-slate-500 dark:text-white/40 hover:text-slate-900 dark:hover:text-white")}
                    >
                        Mês Único
                    </button>
                    <button 
                        onClick={() => setMode("comparative")}
                        className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors", mode === "comparative" ? "bg-white text-slate-900 shadow-sm border border-slate-200/50 dark:border-transparent dark:bg-white/10 dark:text-white" : "text-slate-500 dark:text-white/40 hover:text-slate-900 dark:hover:text-white")}
                    >
                        Comparativo
                    </button>
                </div>

                <div className="h-4 w-px bg-slate-200 dark:bg-white/10 hidden md:block" />
                
                {/* Period Selectors */}
                <div className="flex flex-wrap items-center gap-2">
                    {mode === "single" ? (
                        <>
                            {!startDateParam && (
                                <SmartMonthPicker 
                                    value={new Date(year, month - 1, 1)}
                                    onChange={(d) => {
                                        setYear(d.getFullYear());
                                        setMonth(d.getMonth() + 1);
                                    }}
                                />
                            )}
                        </>
                    ) : (
                        <div className="flex items-center gap-2">
                            <SmartMonthPicker
                                value={new Date(year, monthStart - 1, 1)}
                                onChange={(d) => {
                                    const y = d.getFullYear();
                                    const m = d.getMonth() + 1;
                                    setYear(y);
                                    setMonthStart(m);
                                    if (m > monthEnd) setMonthEnd(m);
                                }}
                            />
                            <span className="text-slate-400 dark:text-white/30 text-xs">-</span>
                            <SmartMonthPicker
                                value={new Date(year, monthEnd - 1, 1)}
                                onChange={(d) => {
                                    const y = d.getFullYear();
                                    const m = d.getMonth() + 1;
                                    setYear(y);
                                    setMonthEnd(m);
                                    if (m < monthStart) setMonthStart(m);
                                }}
                            />
                        </div>
                    )}
                </div>

                <div className="h-4 w-px bg-slate-200 dark:bg-white/10 hidden md:block" />

                {/* Taxes Mode Toggle */}
                <div className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-lg border border-slate-200/50 dark:border-white/5">
                    {(["auto", "estimated", "actual"] as TaxesMode[]).map((m) => (
                        <button
                            key={m}
                            onClick={() => setTaxesMode(m)}
                            className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors", (activeTaxesMode || taxesMode) === m ? "bg-white text-slate-900 shadow-sm border border-slate-200/50 dark:border-transparent dark:bg-white/10 dark:text-white" : "text-slate-500 dark:text-white/40 hover:text-slate-900 dark:hover:text-white")}
                        >
                            {TAXES_MODE_LABELS[m]}
                        </button>
                    ))}
                </div>

            </div>
            
            <div className="text-[10px] uppercase tracking-widest text-slate-400 dark:text-white/30 font-semibold hidden lg:block">
                Controle de DRE
            </div>
        </div>

        {/* Loading / Error States */}
        {isLoading && (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0a0a] text-slate-500 dark:text-white/50 shadow-sm dark:shadow-2xl">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            <span className="text-sm font-medium">Carregando DRE...</span>
          </div>
        )}

        {isError && !isLoading && (
          <div className="flex h-36 items-center justify-center gap-2 rounded-2xl border border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 shadow-sm dark:shadow-2xl">
            <AlertCircle size={18} />
            <span className="text-sm font-medium">Erro ao carregar dados. Verifique o backend.</span>
          </div>
        )}

        {/* DRE Tables */}
        {!isLoading && !isError && mode === "single" && singleData && <DRETable mode="single" singleData={singleData} />}
        {!isLoading && !isError && mode === "comparative" && comparativeData && (
          <DRETable mode="comparative" comparativeData={comparativeData} />
        )}
      </div>
    </div>
  );
}
