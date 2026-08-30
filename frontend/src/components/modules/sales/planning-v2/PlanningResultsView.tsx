"use client";

import { AlertTriangle, Banknote, ChartNoAxesCombined, Percent, ShoppingBag, TrendingUp } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SOPFinancialsResponse } from "@/components/modules/sales/sop/types";
import { cn } from "@/lib/utils";
import { formatCompactCurrency, formatCurrency, formatMonth, formatNumber, formatPercent } from "./formatters";

interface PlanningResultsViewProps {
  financials: SOPFinancialsResponse | null;
  hasPendingChanges: boolean;
}

export function PlanningResultsView({ financials, hasPendingChanges }: Readonly<PlanningResultsViewProps>) {
  if (!financials) {
    return <div className="rounded-xl border border-dashed border-border bg-white p-10 text-center text-sm text-muted-foreground">Ainda não há resultado calculado para este ciclo.</div>;
  }

  const chartData = financials.monthly.map((month) => ({
    label: formatMonth(month.year, month.month),
    revenue: month.gross_revenue,
    profit: month.operating_profit,
    margin: month.operating_margin_pct,
  }));

  return (
    <div className="space-y-5">
      {hasPendingChanges ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5" />Salve as alterações operacionais para recalcular o resultado.
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ResultMetric label="Vendas" value={`${formatNumber(financials.summary.sales_qty)} un.`} icon={ShoppingBag} />
        <ResultMetric label="Faturamento bruto" value={formatCurrency(financials.summary.gross_revenue)} icon={Banknote} />
        <ResultMetric label="Resultado operacional" value={formatCurrency(financials.summary.operating_profit)} icon={TrendingUp} danger={financials.summary.operating_profit < 0} />
        <ResultMetric label="Margem operacional" value={formatPercent(financials.summary.operating_margin_pct)} icon={Percent} danger={financials.summary.operating_margin_pct < 0} />
        <ResultMetric label="Caixa após importações" value={formatCurrency(financials.summary.cash_after_purchases)} icon={ChartNoAxesCombined} danger={financials.summary.cash_after_purchases < 0} />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-950">Receita, resultado e margem</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">A visão mensal equivalente à “Visão Geral” da planilha.</p>
        </div>
        <div className="h-80 px-2 py-5">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#71717a" }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="money" tickFormatter={formatCompactCurrency} tick={{ fontSize: 10, fill: "#71717a" }} axisLine={false} tickLine={false} width={72} />
              <YAxis yAxisId="margin" orientation="right" tickFormatter={(value) => `${value}%`} tick={{ fontSize: 10, fill: "#71717a" }} axisLine={false} tickLine={false} width={46} />
              <Tooltip formatter={(value, name) => [name === "margin" ? formatPercent(Number(value)) : formatCurrency(Number(value)), name === "revenue" ? "Faturamento" : name === "profit" ? "Resultado" : "Margem"]} />
              <Bar yAxisId="money" dataKey="revenue" name="revenue" fill="#d4d4d8" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="money" dataKey="profit" name="profit" fill="#059669" radius={[4, 4, 0, 0]} />
              <Line yAxisId="margin" type="monotone" dataKey="margin" name="margin" stroke="#7c3aed" strokeWidth={2} dot={{ r: 2 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-950">DRE mensal do planejamento</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Receita → deduções → custos operacionais → CMV → resultado.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] border-collapse text-xs">
            <thead className="bg-zinc-950 text-white">
              <tr>
                <th className="px-3 py-2.5 text-left">Mês</th>
                <th className="px-3 py-2.5 text-right">Faturamento bruto</th>
                <th className="px-3 py-2.5 text-right">Comissões</th>
                <th className="px-3 py-2.5 text-right">Frete</th>
                <th className="px-3 py-2.5 text-right">Receita líquida</th>
                <th className="px-3 py-2.5 text-right">Impostos</th>
                <th className="px-3 py-2.5 text-right">Ads</th>
                <th className="px-3 py-2.5 text-right">Logística</th>
                <th className="px-3 py-2.5 text-right">Fixos</th>
                <th className="px-3 py-2.5 text-right">CMV</th>
                <th className="px-3 py-2.5 text-right">Crédito tributário</th>
                <th className="px-3 py-2.5 text-right">Resultado</th>
                <th className="px-3 py-2.5 text-right">Margem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {financials.monthly.map((month) => (
                <tr key={`${month.year}-${month.month}`} className="hover:bg-muted/20">
                  <td className="px-3 py-2.5 font-semibold text-zinc-900">{formatMonth(month.year, month.month)}</td>
                  <ResultCell value={month.gross_revenue} strong />
                  <ResultCell value={-month.commission_cost} />
                  <ResultCell value={-month.freight_cost} />
                  <ResultCell value={month.net_revenue} strong />
                  <ResultCell value={-month.tax_cost} />
                  <ResultCell value={-month.ads_cost} />
                  <ResultCell value={-month.logistics_cost} />
                  <ResultCell value={-month.fixed_cost} />
                  <ResultCell value={-month.cmv} />
                  <ResultCell value={month.tax_credit} positive />
                  <ResultCell value={month.operating_profit} strong positive={month.operating_profit >= 0} danger={month.operating_profit < 0} />
                  <td className={cn("px-3 py-2.5 text-right font-mono font-bold", month.operating_margin_pct < 0 ? "text-red-700" : "text-emerald-700")}>{formatPercent(month.operating_margin_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ResultMetric({ label, value, icon: Icon, danger = false }: Readonly<{ label: string; value: string; icon: typeof ShoppingBag; danger?: boolean }>) {
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">{label}<Icon className={cn("h-4 w-4", danger ? "text-red-600" : "text-emerald-600")} /></div>
      <div className={cn("mt-3 font-mono text-xl font-semibold", danger ? "text-red-700" : "text-zinc-950")}>{value}</div>
    </div>
  );
}

function ResultCell({ value, strong = false, positive = false, danger = false }: Readonly<{ value: number; strong?: boolean; positive?: boolean; danger?: boolean }>) {
  return (
    <td className={cn("px-3 py-2.5 text-right font-mono tabular-nums", strong && "font-bold", positive && value > 0 && "text-emerald-700", danger && "text-red-700", !positive && value < 0 && "text-zinc-600")}>
      {Math.abs(value) < 0.01 ? "—" : formatCurrency(value)}
    </td>
  );
}

