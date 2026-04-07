"use client";

import { useState } from "react";
import { Calculator, ChevronDown, ChevronRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  DREBlock,
  DREBlockComparative,
  DREComparativeResponse,
  DRELineComparative,
  DRELineItem,
  DREResponse,
} from "@/types/finance";

type DRETableProps =
  | { mode: "single"; singleData: DREResponse; comparativeData?: never }
  | { mode: "comparative"; comparativeData: DREComparativeResponse; singleData?: never };

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatValue = (value: number, displayMode: "currency" | "percent" = "currency") =>
  displayMode === "percent" ? `${value.toFixed(2)}%` : formatCurrency(value);

const formatPercent = (pct: number | null) => (pct == null ? "-" : `${pct.toFixed(1)}%`);

const BLOCK_STYLE: Record<string, { text: string; chip: string; line: string }> = {
  revenue: {
    text: "text-emerald-700 dark:text-emerald-300",
    chip: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
    line: "border-emerald-200/70 dark:border-emerald-900/40",
  },
  cogs: {
    text: "text-blue-700 dark:text-blue-300",
    chip: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    line: "border-blue-200/70 dark:border-blue-900/40",
  },
  variable: {
    text: "text-amber-700 dark:text-amber-300",
    chip: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
    line: "border-amber-200/70 dark:border-amber-900/40",
  },
  fixed: {
    text: "text-slate-700 dark:text-slate-200",
    chip: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    line: "border-slate-200/70 dark:border-slate-800",
  },
  financial: {
    text: "text-rose-700 dark:text-rose-300",
    chip: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
    line: "border-rose-200/70 dark:border-rose-900/40",
  },
};

function ValueText({
  value,
  isDeduction,
  isResult,
  displayMode,
}: {
  value: number;
  isDeduction?: boolean;
  isResult?: boolean;
  displayMode?: "currency" | "percent";
}) {
  return (
    <span
      className={cn(
        "tabular-nums",
        isDeduction && "text-rose-500 dark:text-rose-400",
        !isDeduction && !isResult && "text-slate-700 dark:text-slate-300",
        isResult && value > 0 && "font-semibold text-emerald-600 dark:text-emerald-400",
        isResult && value < 0 && "font-semibold text-rose-600 dark:text-rose-400",
        isResult && value === 0 && "font-semibold text-slate-900 dark:text-white"
      )}
    >
      {formatValue(value, displayMode)}
    </span>
  );
}

function SingleTable({ data }: { data: DREResponse }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(data.blocks.map((block) => [block.id, true]))
  );

  return (
    <Card className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/95 shadow-sm dark:border-slate-800 dark:bg-slate-950/95">
      <CardHeader className="border-b border-slate-200/80 bg-slate-50/70 px-6 py-5 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-white">
              <Calculator className="h-4 w-4 text-slate-500" />
              Estrutura Contábil
            </CardTitle>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Leitura detalhada por bloco, subtotal e impacto sobre a receita bruta.
            </p>
          </div>
          <div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">
            Competência {data.period_label}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="grid grid-cols-[minmax(0,1fr)_180px_120px] items-center gap-4 border-b border-slate-200/80 bg-slate-50/80 px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
          <span>Descrição</span>
          <span className="text-right">Valor</span>
          <span className="text-right">% Rec. Bruta</span>
        </div>

        {data.blocks.map((block: DREBlock) => {
          const style = BLOCK_STYLE[block.id] ?? BLOCK_STYLE.fixed;
          return (
            <section key={block.id} className={cn("border-b last:border-b-0", style.line)}>
              <button
                type="button"
                onClick={() => setExpanded((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                className="grid w-full grid-cols-[minmax(0,1fr)_180px_120px] items-center gap-4 px-6 py-5 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
              >
                <div className="flex items-center gap-3">
                  <span className={cn("rounded-full p-1.5", style.chip)}>
                    {expanded[block.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </span>
                  <div>
                    <div className={cn("text-sm font-semibold", style.text)}>{block.label}</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{block.result_label}</div>
                  </div>
                </div>
                <div className="text-right text-base font-semibold tabular-nums text-slate-950 dark:text-white">
                  {formatCurrency(block.result_value)}
                </div>
                <div className="text-right text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {formatPercent(block.pct_gross)}
                </div>
              </button>

              {expanded[block.id] && (
                <div className="bg-white dark:bg-slate-950">
                  {block.items.map((item: DRELineItem) => (
                    <div
                      key={item.key}
                      className={cn(
                        "grid grid-cols-[minmax(0,1fr)_180px_120px] items-center gap-4 px-6 py-3",
                        item.is_result
                          ? "border-y border-slate-200/80 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/50"
                          : "border-t border-slate-100/80 dark:border-slate-900",
                        item.is_subitem && "bg-slate-50/40 dark:bg-slate-900/20"
                      )}
                    >
                      <div
                        className={cn(
                          "min-w-0 text-sm",
                          item.is_result
                            ? "font-semibold text-slate-950 dark:text-white"
                            : "text-slate-600 dark:text-slate-300",
                          item.is_subitem && "pl-8 text-slate-500 dark:text-slate-400"
                        )}
                      >
                        {item.label}
                      </div>
                      <div className="text-right text-sm">
                        <ValueText value={item.value} isDeduction={item.is_deduction} isResult={item.is_result} displayMode={item.display_mode} />
                      </div>
                      <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                        {item.pct_gross != null ? formatPercent(item.pct_gross) : ""}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </CardContent>
    </Card>
  );
}

function ComparativeTable({ data }: { data: DREComparativeResponse }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(data.blocks.map((block) => [block.id, true]))
  );

  const colWidth = "w-32";

  return (
    <Card className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white/95 shadow-sm dark:border-slate-800 dark:bg-slate-950/95">
      <CardHeader className="border-b border-slate-200/80 bg-slate-50/70 px-6 py-5 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-white">
              <Calculator className="h-4 w-4 text-slate-500" />
              Comparativo Mensal
            </CardTitle>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Evolução por competência para acompanhar tendência, alavancas e pressão sobre margem.
            </p>
          </div>
          <div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400">
            {data.period_labels[0]} até {data.period_labels[data.period_labels.length - 1]}
          </div>
        </div>
      </CardHeader>

      <CardContent className="overflow-x-auto p-0">
        <div className="min-w-max">
          <div className="grid grid-flow-col auto-cols-max items-center gap-4 border-b border-slate-200/80 bg-slate-50/80 px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <span className="w-72">Descrição</span>
            {data.period_labels.map((label) => (
              <span key={label} className={cn(colWidth, "text-right")}>
                {label}
              </span>
            ))}
          </div>

          {data.blocks.map((block: DREBlockComparative) => {
            const style = BLOCK_STYLE[block.id] ?? BLOCK_STYLE.fixed;
            return (
              <section key={block.id} className={cn("border-b last:border-b-0", style.line)}>
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [block.id]: !prev[block.id] }))}
                  className="grid w-full grid-flow-col auto-cols-max items-center gap-4 px-6 py-5 text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
                >
                  <div className="flex w-72 items-center gap-3">
                    <span className={cn("rounded-full p-1.5", style.chip)}>
                      {expanded[block.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </span>
                    <div className={cn("text-sm font-semibold", style.text)}>{block.label}</div>
                  </div>
                  {block.result_months.map((col) => (
                    <div key={col.period_label} className={cn(colWidth, "text-right text-base font-semibold tabular-nums text-slate-950 dark:text-white")}>
                      {formatCurrency(col.value)}
                    </div>
                  ))}
                </button>

                {expanded[block.id] && (
                  <div className="bg-white dark:bg-slate-950">
                    {block.items.map((item: DRELineComparative) => (
                      <div
                        key={item.key}
                        className={cn(
                          "grid grid-flow-col auto-cols-max items-center gap-4 px-6 py-3",
                          item.is_result
                            ? "border-y border-slate-200/80 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/50"
                            : "border-t border-slate-100/80 dark:border-slate-900",
                          item.is_subitem && "bg-slate-50/40 dark:bg-slate-900/20"
                        )}
                      >
                        <div
                          className={cn(
                            "w-72 min-w-0 text-sm",
                            item.is_result
                              ? "font-semibold text-slate-950 dark:text-white"
                              : "text-slate-600 dark:text-slate-300",
                            item.is_subitem && "pl-8 text-slate-500 dark:text-slate-400"
                          )}
                        >
                          {item.label}
                        </div>
                        {item.months.map((col) => (
                          <div key={col.period_label} className={cn(colWidth, "text-right text-sm")}>
                            <ValueText
                              value={col.value}
                              isDeduction={item.is_deduction}
                              isResult={item.is_result}
                              displayMode={item.display_mode}
                            />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function DRETable(props: DRETableProps) {
  if (props.mode === "single") {
    return <SingleTable data={props.singleData} />;
  }

  return <ComparativeTable data={props.comparativeData} />;
}
