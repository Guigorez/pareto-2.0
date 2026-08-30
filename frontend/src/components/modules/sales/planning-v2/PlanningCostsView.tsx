"use client";

import { AlertTriangle, Boxes, Coins, Percent, Receipt, Truck } from "lucide-react";
import type { SOPFinancialsResponse } from "@/components/modules/sales/sop/types";
import { formatCurrency, formatMonth, formatPercent } from "./formatters";

interface PlanningCostsViewProps {
  financials: SOPFinancialsResponse | null;
  hasPendingChanges: boolean;
}

export function PlanningCostsView({ financials, hasPendingChanges }: Readonly<PlanningCostsViewProps>) {
  if (!financials) {
    return <EmptyCosts />;
  }

  const variableCosts = financials.monthly.reduce(
    (total, month) => total + month.commission_cost + month.freight_cost + month.tax_cost + month.ads_cost + month.logistics_cost,
    0,
  );
  const fixedCosts = financials.monthly.reduce((total, month) => total + month.fixed_cost, 0);
  const premises = financials.premises;
  const premiseRows = [
    ["Dólar de compras", `R$ ${premises.exchange_rate.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
    ["Frete marítimo", formatCurrency(premises.freight_value)],
    ["Seguro internacional", formatCurrency(premises.insurance_value)],
    ["THC / capatazia", formatCurrency(premises.thc_value)],
    ["Siscomex", formatCurrency(premises.siscomex_value)],
    ["Agente de carga", formatCurrency(premises.freight_agent_fee)],
    ["Marinha mercante", formatCurrency(premises.merchant_marine_tax)],
    ["Armazenagem", formatCurrency(premises.storage_fee)],
    ["Despacho aduaneiro", formatCurrency(premises.customs_broker_fee)],
    ["Transporte nacional", formatCurrency(premises.national_transport_cost)],
    ["ICMS", formatPercent(premises.icms_fixed_cost)],
    ["Capacidade 40 HC", `${premises.container_capacity_cbm.toLocaleString("pt-BR")} m³`],
  ];

  return (
    <div className="space-y-5">
      {hasPendingChanges ? <StaleWarning /> : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CostMetric label="Custos variáveis" value={formatCurrency(variableCosts)} detail="Comissões, fretes, impostos, Ads e logística" icon={Percent} />
        <CostMetric label="Custos fixos alocados" value={formatCurrency(fixedCosts)} detail="Custo fixo unitário aplicado ao volume" icon={Receipt} />
        <CostMetric label="CMV contábil" value={formatCurrency(financials.summary.cmv)} detail="Reconhecido na venda, não no caixa do contêiner" icon={Coins} />
        <CostMetric label="Caixa de importação" value={formatCurrency(financials.summary.total_import_cash)} detail="1º pagamento + Mold + nacionalização" icon={Truck} />
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-950">Custos mensais do plano</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Separação entre custo de vender, custo do produto e desembolso de importação.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] border-collapse text-xs">
            <thead className="bg-zinc-950 text-white">
              <tr>
                <th className="px-3 py-2.5 text-left">Mês</th>
                <th className="px-3 py-2.5 text-right">Comissões</th>
                <th className="px-3 py-2.5 text-right">Frete de vendas</th>
                <th className="px-3 py-2.5 text-right">Impostos</th>
                <th className="px-3 py-2.5 text-right">Ads</th>
                <th className="px-3 py-2.5 text-right">Logística</th>
                <th className="px-3 py-2.5 text-right">Fixos</th>
                <th className="px-3 py-2.5 text-right">CMV</th>
                <th className="px-3 py-2.5 text-right">1º pgto.</th>
                <th className="px-3 py-2.5 text-right">Mold</th>
                <th className="px-3 py-2.5 text-right">Nacionalização</th>
                <th className="px-3 py-2.5 text-right">Total importação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {financials.monthly.map((month) => (
                <tr key={`${month.year}-${month.month}`} className="hover:bg-muted/20">
                  <td className="px-3 py-2.5 font-semibold text-zinc-900">{formatMonth(month.year, month.month)}</td>
                  <CostCell value={month.commission_cost} />
                  <CostCell value={month.freight_cost} />
                  <CostCell value={month.tax_cost} />
                  <CostCell value={month.ads_cost} />
                  <CostCell value={month.logistics_cost} />
                  <CostCell value={month.fixed_cost} />
                  <CostCell value={month.cmv} strong />
                  <CostCell value={month.first_payment} accent="blue" />
                  <CostCell value={month.mold} accent="amber" />
                  <CostCell value={month.nationalization} accent="emerald" />
                  <CostCell value={month.total_import_cash} strong />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.42fr)]">
        <section className="rounded-xl border border-border bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-violet-600" />
            <h2 className="text-sm font-semibold text-zinc-950">Como a importação vira três pagamentos</h2>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <PaymentRule title="1º pagamento" value={formatCurrency(financials.summary.first_payment)} description={`${premises.payment_split.first_payment_pct}% do FOB convertido pelo dólar da operação`} tone="blue" />
            <PaymentRule title="Mold / saldo" value={formatCurrency(financials.summary.mold)} description={`${premises.payment_split.mold_pct}% do FOB e eventual saldo de PI`} tone="amber" />
            <PaymentRule title="Nacionalização" value={formatCurrency(financials.summary.nationalization)} description="Tributos, fretes, armazenagem, despacho e demais custos no Brasil" tone="emerald" />
          </div>
          {financials.summary.unmatched_products > 0 ? (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {financials.summary.unmatched_products} produto(s) planejado(s) não foram encontrados no catálogo de compras. O custo de importação deles está incompleto.
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-white p-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-zinc-950">Premissas do simulador</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Fonte: simulador rápido de compras.</p>
          <dl className="mt-3 divide-y divide-border">
            {premiseRows.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-2 text-xs">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-mono font-semibold text-zinc-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function CostMetric({ label, value, detail, icon: Icon }: Readonly<{ label: string; value: string; detail: string; icon: typeof Percent }>) {
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        {label}<Icon className="h-4 w-4 text-emerald-600" />
      </div>
      <div className="mt-3 font-mono text-xl font-semibold text-zinc-950">{value}</div>
      <p className="mt-1 text-[10px] text-muted-foreground">{detail}</p>
    </div>
  );
}

function CostCell({ value, strong = false, accent }: Readonly<{ value: number; strong?: boolean; accent?: "blue" | "amber" | "emerald" }>) {
  const tone = accent === "blue" ? "text-blue-700" : accent === "amber" ? "text-amber-700" : accent === "emerald" ? "text-emerald-700" : "text-zinc-700";
  return <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${tone} ${strong ? "font-bold" : ""}`}>{Math.abs(value) < 0.01 ? "—" : formatCurrency(value)}</td>;
}

function PaymentRule({ title, value, description, tone }: Readonly<{ title: string; value: string; description: string; tone: "blue" | "amber" | "emerald" }>) {
  const className = tone === "blue" ? "border-blue-200 bg-blue-50 text-blue-900" : tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-900";
  return (
    <div className={`rounded-lg border p-3 ${className}`}>
      <div className="text-xs font-semibold">{title}</div>
      <div className="mt-2 font-mono text-lg font-bold">{value}</div>
      <p className="mt-1 text-[10px] opacity-80">{description}</p>
    </div>
  );
}

function StaleWarning() {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
      <AlertTriangle className="h-3.5 w-3.5" />Salve as alterações de metas e compras para atualizar estes custos.
    </div>
  );
}

function EmptyCosts() {
  return <div className="rounded-xl border border-dashed border-border bg-white p-10 text-center text-sm text-muted-foreground">Ainda não há dados financeiros para este ciclo.</div>;
}

