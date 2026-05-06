"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, BarChart3, Loader2, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { DRETable } from "./DRETable";
import { useDRE, useDREComparative } from "@/hooks/use-dre";
import { DREComparativeResponse, DREResponse } from "@/types/finance";
import { cn } from "@/lib/utils";
import { DateRangeFilter } from "@/components/common/DateRangeFilter";

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;

type TaxesMode = "auto" | "estimated" | "actual";

const TAXES_MODE_LABELS: Record<TaxesMode, string> = {
  auto: "Auto",
  estimated: "Previsto",
  actual: "Real",
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatPercent = (value: number) => `${value.toFixed(2)}%`;

function SummaryCard({
  title,
  value,
  accent,
  icon,
}: {
  title: string;
  value: string;
  accent: "emerald" | "blue" | "amber" | "slate" | "rose";
  icon: React.ReactNode;
}) {
  const accentClasses = {
    emerald: "from-emerald-500/12 to-emerald-500/0 border-emerald-200/70 text-emerald-700 dark:border-emerald-900/60 dark:text-emerald-300",
    blue: "from-blue-500/12 to-blue-500/0 border-blue-200/70 text-blue-700 dark:border-blue-900/60 dark:text-blue-300",
    amber: "from-amber-500/12 to-amber-500/0 border-amber-200/70 text-amber-700 dark:border-amber-900/60 dark:text-amber-300",
    slate: "from-slate-500/10 to-slate-500/0 border-slate-200/80 text-slate-700 dark:border-slate-800 dark:text-slate-200",
    rose: "from-rose-500/12 to-rose-500/0 border-rose-200/70 text-rose-700 dark:border-rose-900/60 dark:text-rose-300",
  };

  return (
    <div
      className={cn(
        "rounded-2xl border bg-gradient-to-br p-4 shadow-sm",
        "bg-white dark:bg-slate-950",
        accentClasses[accent]
      )}
    >
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          {title}
        </span>
        <span className="rounded-xl bg-white/80 p-2 text-current shadow-sm dark:bg-slate-900/80">{icon}</span>
      </div>
      <div className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">{value}</div>
    </div>
  );
}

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
  const grossMarginPercent =
    singleData && singleData.net_revenue > 0 ? (singleData.gross_profit / singleData.net_revenue) * 100 : 0;

  return (
    <div className="min-h-full bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.08),_transparent_22%),radial-gradient(circle_at_top_right,_rgba(59,130,246,0.08),_transparent_24%)] px-[6%] py-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
          <div className="grid gap-6 px-6 py-6 lg:grid-cols-[1fr_1fr] lg:px-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <BarChart3 className="h-3.5 w-3.5" />
                DRE Executivo
              </div>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  Demonstração do Resultado
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                  Visão gerencial da competência <span className="font-semibold text-slate-900 dark:text-slate-100">{periodLabel}</span>,
                  com estrutura contábil consolidada.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-900">
                  <button
                    onClick={() => setMode("single")}
                    className={cn(
                      "rounded-full px-4 py-2 text-xs font-semibold transition",
                      mode === "single"
                        ? "bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    Mês único
                  </button>
                  <button
                    onClick={() => setMode("comparative")}
                    className={cn(
                      "rounded-full px-4 py-2 text-xs font-semibold transition",
                      mode === "comparative"
                        ? "bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    Comparativo
                  </button>
                </div>
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    activeTaxesMode === "actual"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : activeTaxesMode === "estimated"
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                        : "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                  )}
                >
                  Base {activeTaxesMode === "actual" ? "Real" : activeTaxesMode === "estimated" ? "Prevista" : "Automática"}
                </span>
              </div>
            </div>

            <div className="rounded-[24px] border border-slate-200 bg-slate-50/80 p-5 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                Filtros do relatório
              </div>
              
              <div className="flex flex-col gap-4">
                {mode === "single" ? (
                  <div className="flex items-center gap-3">
                    <DateRangeFilter />
                    <div className="h-9 w-px bg-slate-200 dark:bg-slate-800" />
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="h-9 rounded-[12px] border border-slate-200 bg-white px-3 text-[11px] font-black uppercase tracking-tight text-slate-900 outline-none transition focus:border-emerald-400 dark:border-white/10 dark:bg-[#0a0a0a] dark:text-white"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="h-11 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <select
                      value={monthStart}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMonthStart(v);
                        if (v > monthEnd) setMonthEnd(v);
                      }}
                      className="h-11 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {MONTHS.map((m, i) => (
                        <option key={i + 1} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <select
                      value={monthEnd}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMonthEnd(v);
                        if (v < monthStart) setMonthStart(v);
                      }}
                      className="h-11 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {MONTHS.map((m, i) => (
                        <option key={i + 1} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div className="mt-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Base de cálculo
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(["auto", "estimated", "actual"] as TaxesMode[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setTaxesMode(m)}
                      className={cn(
                        "rounded-2xl border px-3 py-2 text-xs font-semibold transition",
                        taxesMode === m
                          ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                      )}
                    >
                      {TAXES_MODE_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>
              </div>
            </div>
          </div>

          {mode === "single" && singleData && (
            <div className="grid gap-3 border-t border-slate-200/80 bg-slate-50/60 px-6 py-5 dark:border-slate-800 dark:bg-slate-900/40 lg:grid-cols-5 lg:px-8">
              <SummaryCard title="Faturamento Real" value={formatCurrency(singleData.net_revenue)} accent="emerald" icon={<Wallet className="h-4 w-4" />} />
              <SummaryCard title="Lucro Bruto" value={formatCurrency(singleData.gross_profit)} accent="blue" icon={<TrendingUp className="h-4 w-4" />} />
              <SummaryCard title="Margem Bruta" value={formatPercent(grossMarginPercent)} accent="blue" icon={<BarChart3 className="h-4 w-4" />} />
              <SummaryCard title="Margem de Contribuição Real" value={formatCurrency(singleData.contribution_margin)} accent="amber" icon={<TrendingUp className="h-4 w-4" />} />
              <SummaryCard title="Lucro Líquido" value={formatCurrency(singleData.net_income)} accent={singleData.net_income >= 0 ? "slate" : "rose"} icon={<TrendingDown className="h-4 w-4" />} />
            </div>
          )}
        </section>

        {isLoading && (
          <div className="flex h-64 items-center justify-center rounded-[28px] border border-slate-200 bg-white text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            <span className="text-sm font-medium">Carregando DRE...</span>
          </div>
        )}

        {isError && !isLoading && (
          <div className="flex h-36 items-center justify-center gap-2 rounded-[28px] border border-rose-200 bg-rose-50 text-rose-600 shadow-sm dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
            <AlertCircle size={18} />
            <span className="text-sm font-medium">Erro ao carregar dados. Verifique o backend.</span>
          </div>
        )}

        {!isLoading && !isError && mode === "single" && singleData && <DRETable mode="single" singleData={singleData} />}
        {!isLoading && !isError && mode === "comparative" && comparativeData && (
          <DRETable mode="comparative" comparativeData={comparativeData} />
        )}
      </div>
    </div>
  );
}
