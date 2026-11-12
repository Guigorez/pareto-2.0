"use client";

import React, { useMemo } from "react";
import { formatCurrency } from "@/lib/utils";
import { DREOperationalMonthRecord } from "@/types/dre";
import { TagBadge } from "@/components/ui/tag-badge";
import {
  TrendingUp,
  PieChart as PieIcon,
  ShieldCheck,
  Target,
  ArrowRight,
} from "lucide-react";

interface DREChartsViewProps {
  data: DREOperationalMonthRecord[];
  selectedMonth: number | "all";
}

export function DREChartsView({ data, selectedMonth }: DREChartsViewProps) {
  const revenueColor = "var(--chart-1)";
  const profitColor = "var(--chart-2)";
  // Aggregate for all months or filter selected
  const activeRecords = useMemo(() => {
    if (selectedMonth === "all") return data;
    const monthKeyPart = String(selectedMonth).padStart(2, "0");
    const found = data.filter((d) => d.monthKey.endsWith(`-${monthKeyPart}`));
    return found.length > 0 ? found : data;
  }, [data, selectedMonth]);

  const totals = useMemo(() => {
    const gross = activeRecords.reduce((acc, m) => acc + m.grossRevenue, 0);
    const comm = activeRecords.reduce((acc, m) => acc + m.marketplaceCommission, 0);
    const freight = activeRecords.reduce((acc, m) => acc + m.freightCost, 0);
    const netRev = activeRecords.reduce((acc, m) => acc + m.netRevenue, 0);
    const cmv = activeRecords.reduce((acc, m) => acc + m.cmv, 0);
    const grossMargin = activeRecords.reduce((acc, m) => acc + m.grossMargin, 0);
    const taxes = activeRecords.reduce((acc, m) => acc + m.taxes, 0);
    const fixed = activeRecords.reduce((acc, m) => acc + m.fixedCosts, 0);
    const ads = activeRecords.reduce((acc, m) => acc + m.adsSpend, 0);
    const lisa = activeRecords.reduce((acc, m) => acc + m.lisaLogistics, 0);
    const netProfit = activeRecords.reduce((acc, m) => acc + m.netProfit, 0);

    const marginPct = netRev > 0 ? (grossMargin / netRev) * 100 : 0;
    const netMarginPct = gross > 0 ? (netProfit / gross) * 100 : 0;

    // Break-even (Ponto de Equilíbrio Operacional)
    // BEP = Custos Fixos Totais / Índice da Margem de Contribuição
    const fixedTotal = fixed + lisa;
    const contributionMarginRatio = netRev > 0 ? (grossMargin - ads) / netRev : 0;
    const breakEvenRevenue =
      contributionMarginRatio > 0 ? fixedTotal / contributionMarginRatio : 0;
    const safetyMarginPct =
      gross > 0 && breakEvenRevenue > 0
        ? ((gross - breakEvenRevenue) / gross) * 100
        : 0;

    return {
      gross,
      comm,
      freight,
      netRev,
      cmv,
      grossMargin,
      taxes,
      fixed,
      ads,
      lisa,
      netProfit,
      marginPct,
      netMarginPct,
      breakEvenRevenue,
      safetyMarginPct,
    };
  }, [activeRecords]);

  // Waterfall Steps
  const waterfallSteps = useMemo(() => {
    const g = totals.gross || 1;
    return [
      {
        label: "Faturamento Bruto",
        amount: totals.gross,
        pct: 100,
        type: "positive",
        color: "bg-emerald-500",
      },
      {
        label: "(-) Comissões Marketplaces",
        amount: -totals.comm,
        pct: (totals.comm / g) * 100,
        type: "negative",
        color: "bg-amber-500",
      },
      {
        label: "(-) Fretes Operacionais",
        amount: -totals.freight,
        pct: (totals.freight / g) * 100,
        type: "negative",
        color: "bg-orange-500",
      },
      {
        label: "(=) Faturamento Líquido",
        amount: totals.netRev,
        pct: (totals.netRev / g) * 100,
        type: "subtotal",
        color: "bg-blue-500",
      },
      {
        label: "(-) CMV (Produtos)",
        amount: -totals.cmv,
        pct: (totals.cmv / g) * 100,
        type: "negative",
        color: "bg-rose-500",
      },
      {
        label: "(-) Marketing & Ads",
        amount: -totals.ads,
        pct: (totals.ads / g) * 100,
        type: "negative",
        color: "bg-indigo-500",
      },
      {
        label: "(-) Custos Fixos & LisaLog",
        amount: -(totals.fixed + totals.lisa),
        pct: ((totals.fixed + totals.lisa) / g) * 100,
        type: "negative",
        color: "bg-zinc-500",
      },
      {
        label: "(-) Impostos Fiscais",
        amount: -totals.taxes,
        pct: (totals.taxes / g) * 100,
        type: "negative",
        color: "bg-red-400",
      },
      {
        label: "(=) Lucro Líquido / EBITDA",
        amount: totals.netProfit,
        pct: (totals.netProfit / g) * 100,
        type: "result",
        color: "bg-emerald-500",
      },
    ];
  }, [totals]);

  // Max value for scaling monthly charts
  const maxMonthlyRevenue = useMemo(() => {
    return Math.max(...data.map((d) => d.grossRevenue), 1);
  }, [data]);

  return (
    <div className="space-y-6">
      {/* ── 1. CASCATA WATERFALL DE RESULTADOS ── */}
      <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              Cascata Waterfall de Resultados (Do Faturamento Bruto ao Lucro Líquido)
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Decomposição percentual e em R$ de cada etapa de retenção e absorção de margem.
            </p>
          </div>
          <TagBadge color="#3b82f6" className="font-mono text-[11px]">
            {selectedMonth === "all" ? "Consolidado Ano" : `Mês ${selectedMonth}`}
          </TagBadge>
        </div>

        <div className="space-y-2.5 pt-2">
          {waterfallSteps.map((step, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={
                    step.type === "subtotal" || step.type === "result"
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground"
                  }
                >
                  {step.label}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span
                    className={
                      step.amount < 0
                        ? "text-rose-600 dark:text-rose-400 font-medium"
                        : "text-foreground font-semibold"
                    }
                  >
                    {formatCurrency(step.amount)}
                  </span>
                  <span className="text-[11px] text-muted-foreground w-12 text-right">
                    {step.pct.toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800/80 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${step.color}`}
                  style={{ width: `${Math.min(Math.max(step.pct, 0), 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── 2. GRIDS LADO A LADO: EVOLUÇÃO MÊS A MÊS + INDICADORES BREAK-EVEN ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* EVOLUÇÃO MÊS A MÊS */}
        <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <PieIcon className="w-4 h-4 text-blue-500" />
                Evolução Comparativa Mensal (Receita vs Lucro)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Proporção entre Faturamento Bruto e Lucro Líquido mês a mês.
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-2">
            {data.map((m) => {
              const revWidth = (m.grossRevenue / maxMonthlyRevenue) * 100;
              const profitWidth =
                m.grossRevenue > 0 ? (m.netProfit / m.grossRevenue) * 100 : 0;

              return (
                <div key={m.monthKey} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground w-20">
                      {m.monthName.split("/")[0].trim()}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums text-[11px]">
                      <span className="text-muted-foreground">
                        Rec: {formatCurrency(m.grossRevenue)}
                      </span>
                      <ArrowRight className="w-3 h-3 text-muted-foreground" />
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        Lucro: {formatCurrency(m.netProfit)} ({m.netProfitPct}%)
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-3 rounded bg-zinc-100 dark:bg-zinc-800/70 overflow-hidden flex">
                    <div
                      className="h-full rounded-l"
                      style={{ width: `${revWidth}%`, backgroundColor: revenueColor, opacity: 0.28 }}
                    >
                      <div
                        className="h-full rounded-l"
                        style={{ width: `${Math.max(profitWidth, 2)}%`, backgroundColor: profitColor }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* INDICADORES OPERACIONAIS E BREAK-EVEN */}
        <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-1">
              <Target className="w-4 h-4 text-indigo-500" />
              Ponto de Equilíbrio & Indicadores de Eficiência
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Métricas operacionais de sobrevivência, segurança e esforço comercial.
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                <div className="text-[11px] text-muted-foreground">Ponto de Equilíbrio (Break-even)</div>
                <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
                  {formatCurrency(totals.breakEvenRevenue)}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  Faturamento mínimo mensal para cobrir fixos
                </div>
              </div>

              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                <div className="text-[11px] text-muted-foreground">Margem de Segurança</div>
                <div className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {totals.safetyMarginPct.toFixed(1)}%
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  Distância atual acima do break-even
                </div>
              </div>

              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                <div className="text-[11px] text-muted-foreground">Esforço de Marketing (Ads / Rec.)</div>
                <div className="text-base font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {totals.gross > 0 ? ((totals.ads / totals.gross) * 100).toFixed(1) : 0}%
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {formatCurrency(totals.ads)} investidos em mídia
                </div>
              </div>

              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                <div className="text-[11px] text-muted-foreground">Take-rate Marketplaces</div>
                <div className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                  {totals.gross > 0 ? ((totals.comm / totals.gross) * 100).toFixed(1) : 0}%
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  Comissão média absorvida pelos canais
                </div>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/10 text-xs flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                Diagnóstico de Viabilidade Operacional
              </span>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                Com margem de segurança de {totals.safetyMarginPct.toFixed(1)}%, a operação
                possui margem de manobra confortável contra oscilações de demanda e volatilidade de fretes.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
