"use client";

import React, { useMemo } from "react";
import { AlertTriangle, Boxes, Calculator, CircleDollarSign, Factory, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPFinancialsResponse } from "./types";

interface SOPFinancialOverviewProps {
  financials: SOPFinancialsResponse;
  isStale?: boolean;
}

interface MetricCardProps {
  label: string;
  value: string;
  detail: string;
  tone?: "default" | "blue" | "amber" | "emerald" | "rose";
  icon: React.ComponentType<{ className?: string }>;
}

interface PremiseRowProps {
  label: string;
  value: string;
}

const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const fmtBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(value || 0);

const fmtNumber = (value: number) => new Intl.NumberFormat("pt-BR").format(value || 0);

function MetricCard({
  label,
  value,
  detail,
  tone = "default",
  icon: Icon,
}: Readonly<MetricCardProps>) {
  const tones = {
    default: "text-foreground bg-muted/20",
    blue: "text-blue-700 dark:text-blue-300 bg-blue-500/10",
    amber: "text-amber-700 dark:text-amber-300 bg-amber-500/10",
    emerald: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
    rose: "text-rose-700 dark:text-rose-300 bg-rose-500/10",
  };

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-2xs">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
        <span className={cn("rounded-md p-1.5", tones[tone])}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className={cn("mt-3 text-xl font-bold tracking-tight font-display tabular-nums", tones[tone].split(" ")[0])}>
        {value}
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground">{detail}</p>
    </div>
  );
}

export function SOPFinancialOverview({ financials, isStale = false }: Readonly<SOPFinancialOverviewProps>) {
  const { summary, premises, monthly } = financials;
  const maxCash = useMemo(
    () => Math.max(...monthly.map((item) => Math.abs(item.total_import_cash)), 1),
    [monthly],
  );

  return (
    <section className="space-y-4" aria-label="Visão financeira do planejamento">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground font-display">Visão ponta a ponta</h2>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Receita, resultado operacional e caixa de importação derivados da mesma matriz.
          </p>
          {isStale && (
            <p className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
              Existem alterações não salvas; o custo de importação será recalculado ao salvar.
            </p>
          )}
        </div>
        <span className="text-[10px] text-muted-foreground">
          Custos de importação estimados com as premissas salvas no Simulador de Compras
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Receita bruta projetada"
          value={fmtBRL(summary.gross_revenue)}
          detail={`${fmtNumber(summary.sales_qty)} unidades vendidas`}
          icon={TrendingUp}
          tone="blue"
        />
        <MetricCard
          label="Resultado operacional"
          value={fmtBRL(summary.operating_profit)}
          detail={`${summary.operating_margin_pct.toFixed(1)}% de margem operacional`}
          icon={CircleDollarSign}
          tone={summary.operating_profit >= 0 ? "emerald" : "rose"}
        />
        <MetricCard
          label="Caixa de importação"
          value={fmtBRL(summary.total_import_cash)}
          detail={`${fmtNumber(summary.planned_purchase_qty)} unidades compradas`}
          icon={Factory}
          tone="amber"
        />
        <MetricCard
          label="Estoque final projetado"
          value={`${fmtNumber(summary.ending_stock_units)} un`}
          detail={summary.total_ruptures > 0 ? `${summary.total_ruptures} ocorrências de ruptura` : "Sem ruptura projetada"}
          icon={Boxes}
          tone={summary.total_ruptures > 0 ? "rose" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-2xs">
          <div className="border-b border-border bg-muted/20 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-foreground">Fluxo mensal do plano</h3>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  O caixa de cada compra é separado em primeiro pagamento, mold e nacionalização.
                </p>
              </div>
              <span className="hidden text-[10px] font-mono text-muted-foreground sm:block">
                Acumulado: {fmtBRL(monthly[monthly.length - 1]?.cumulative_cash_flow || 0)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-[11px]">
              <thead className="border-b border-border bg-muted/10 text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Mês</th>
                  <th className="px-3 py-2 text-right font-semibold">Vendas</th>
                  <th className="px-3 py-2 text-right font-semibold">Receita</th>
                  <th className="px-3 py-2 text-right font-semibold">Margem</th>
                  <th className="px-3 py-2 text-right font-semibold text-blue-700 dark:text-blue-300">1º pgto</th>
                  <th className="px-3 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">Mold</th>
                  <th className="px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-300">Nacionalização</th>
                  <th className="px-3 py-2 text-right font-semibold">Caixa após compras</th>
                  <th className="px-4 py-2 text-right font-semibold">Estoque</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {monthly.map((item) => {
                  const cashBar = Math.min(100, (item.total_import_cash / maxCash) * 100);
                  return (
                    <tr key={`${item.year}-${item.month}`} className="transition-colors hover:bg-muted/20">
                      <td className="whitespace-nowrap px-4 py-2 font-semibold text-foreground">
                        {monthNames[item.month - 1]} / {item.year}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtNumber(item.sales_qty)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{fmtBRL(item.gross_revenue)}</td>
                      <td className={cn("px-3 py-2 text-right font-mono tabular-nums", item.operating_margin_pct < 0 ? "text-rose-600" : "text-emerald-600")}>
                        {item.operating_margin_pct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-blue-700 dark:text-blue-300">{fmtBRL(item.first_payment)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300">{fmtBRL(item.mold)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">{fmtBRL(item.nationalization)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        <div className="flex flex-col items-end gap-1">
                          <span className={item.cash_after_purchases < 0 ? "text-rose-600" : "text-foreground"}>{fmtBRL(item.cash_after_purchases)}</span>
                          {item.total_import_cash > 0 && <span className="h-1 w-16 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-amber-500" style={{ width: `${cashBar}%` }} /></span>}
                        </div>
                      </td>
                      <td className={cn("px-4 py-2 text-right font-mono tabular-nums", item.rupture_count > 0 ? "font-bold text-rose-600" : "text-foreground")}>
                        {fmtNumber(item.stock_units)}{item.rupture_count > 0 ? ` · ${item.rupture_count}R` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="rounded-lg border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center gap-2">
            <Factory className="h-3.5 w-3.5 text-primary" />
            <h3 className="text-xs font-semibold text-foreground">Premissas de importação</h3>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
            Fonte: configuração <span className="font-mono">quick_purchase_premissas</span> do simulador.
          </p>
          <div className="mt-4 space-y-2 text-[11px]">
            <PremiseRow label="Câmbio" value={`R$ ${(premises.exchange_rate || 0).toFixed(2)}`} />
            <PremiseRow label="Frete internacional" value={fmtBRL((premises.freight_value || 0) * (premises.exchange_rate || 0))} />
            <PremiseRow label="Seguro + THC" value={fmtBRL(((premises.insurance_value || 0) * (premises.exchange_rate || 0)) + (premises.thc_value || 0))} />
            <PremiseRow label="Capacidade contêiner" value={`${(premises.container_capacity_cbm || 0).toFixed(1)} m³`} />
            <PremiseRow label="Divisão FOB" value={`${premises.payment_split.first_payment_pct}% / ${premises.payment_split.mold_pct}%`} />
          </div>

          <div className="mt-4 rounded-md border border-border bg-muted/20 p-3 text-[10px] leading-relaxed text-muted-foreground">
            <strong className="text-foreground">Como lemos os 3 custos:</strong> primeiro pagamento = 30% do FOB, mold = 70% do FOB e nacionalização = custo real da importação menos os dois pagamentos.
          </div>

          {summary.unmatched_products > 0 && (
            <div className="mt-3 flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-[10px] leading-relaxed text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{summary.unmatched_products} compra(s) não encontrou cadastro no catálogo de importação. O valor ficou zerado até o SKU ser completado.</span>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function PremiseRow({ label, value }: Readonly<PremiseRowProps>) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}
