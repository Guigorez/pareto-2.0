"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  PackageCheck,
  Save,
  Search,
  ShoppingCart,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { SOPMatrixResponse, SOPMonthData, SOPSheet } from "@/components/modules/sales/sop/types";
import { formatCurrency, formatMonth, formatNumber } from "./formatters";

interface SalesInventoryViewProps {
  sheet: SOPSheet;
  matrix: SOPMatrixResponse;
  pendingCount: number;
  isSaving: boolean;
  onUpdateMonth: (
    materialId: number,
    year: number,
    month: number,
    updates: Partial<Pick<SOPMonthData, "target_qty" | "target_price" | "planned_purchase_qty">>,
  ) => void;
  onSave: () => Promise<unknown>;
}

export function SalesInventoryView({
  sheet,
  matrix,
  pendingCount,
  isSaving,
  onUpdateMonth,
  onSave,
}: Readonly<SalesInventoryViewProps>) {
  const periods = useMemo(() => matrix.rows[0]?.months ?? [], [matrix.rows]);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const defaultPeriodKey = useMemo(() => {
    if (periods.length === 0) return "";
    const today = new Date();
    const currentOrFuture = periods.find(
      (period) => period.year > today.getFullYear() || (period.year === today.getFullYear() && period.month >= today.getMonth() + 1),
    );
    const defaultPeriod = currentOrFuture ?? periods[0];
    return `${defaultPeriod.year}-${defaultPeriod.month}`;
  }, [periods]);
  const periodKey = selectedPeriodKey && periods.some((period) => `${period.year}-${period.month}` === selectedPeriodKey)
    ? selectedPeriodKey
    : defaultPeriodKey;

  const [selectedYear, selectedMonth] = periodKey.split("-").map(Number);
  const rows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return matrix.rows
      .map((row) => ({
        ...row,
        selectedMonth: row.months.find((month) => month.year === selectedYear && month.month === selectedMonth),
      }))
      .filter((row) => !normalizedSearch || row.product_name.toLowerCase().includes(normalizedSearch) || row.product_sku.toLowerCase().includes(normalizedSearch));
  }, [matrix.rows, search, selectedMonth, selectedYear]);

  const monthFinance = matrix.financials?.monthly.find(
    (month) => month.year === selectedYear && month.month === selectedMonth,
  );
  const totals = rows.reduce(
    (result, row) => {
      const month = row.selectedMonth;
      if (!month) return result;
      result.target += month.target_qty;
      result.purchases += month.planned_purchase_qty;
      result.stock += month.projected_stock;
      if (month.projected_stock < month.target_qty) result.ruptures += 1;
      return result;
    },
    { target: 0, purchases: 0, stock: 0, ruptures: 0 },
  );
  const today = new Date();
  const selectedIsPast =
    selectedYear < today.getFullYear() ||
    (selectedYear === today.getFullYear() && selectedMonth < today.getMonth() + 1);

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-zinc-950">Vendas, compras e estoque no mesmo mês</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Edite os três motores do plano por produto. O estoque dos meses seguintes é recalculado em sequência.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/vendas/planejamento" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted/50">
            Matriz S&OP atual <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <Button
            type="button"
            onClick={() => void onSave()}
            disabled={pendingCount === 0 || isSaving}
            className="h-9 bg-emerald-600 px-4 text-xs text-white hover:bg-emerald-700"
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {isSaving ? "Salvando..." : pendingCount > 0 ? `Salvar ${pendingCount} alteração(ões)` : "Tudo salvo"}
          </Button>
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Períodos do planejamento">
        {periods.map((period) => {
          const key = `${period.year}-${period.month}`;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedPeriodKey(key)}
              className={cn(
                "shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                periodKey === key ? "border-zinc-950 bg-zinc-950 text-white" : "border-border bg-white text-muted-foreground hover:text-foreground",
              )}
            >
              {formatMonth(period.year, period.month)}
            </button>
          );
        })}
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <OperationMetric label="Meta de vendas" value={`${formatNumber(totals.target)} un.`} icon={Target} />
        <OperationMetric label="Receita planejada" value={formatCurrency(monthFinance?.gross_revenue ?? 0)} icon={ShoppingCart} />
        <OperationMetric label="Compras planejadas" value={`${formatNumber(totals.purchases)} un.`} icon={Boxes} />
        <OperationMetric label="Estoque disponível" value={`${formatNumber(totals.stock)} un.`} icon={PackageCheck} />
        <OperationMetric label="Riscos de ruptura" value={String(totals.ruptures)} icon={AlertTriangle} danger={totals.ruptures > 0} />
      </section>

      {pendingCount > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Os valores financeiros das abas Caixa, Custos e Resultado serão recalculados pelo backend após salvar estas alterações.
        </div>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-950">Plano por produto — {formatMonth(selectedYear, selectedMonth)}</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">Ciclo: {sheet.name}</p>
          </div>
          <label className="relative block w-full md:w-72">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto ou SKU" className="h-9 pl-9 text-xs" />
          </label>
        </div>

        <div className="max-h-[640px] overflow-auto">
          <table className="w-full min-w-[1120px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-950 text-white">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Produto</th>
                <th className="px-3 py-2.5 text-right font-semibold">Vendas realizadas</th>
                <th className="px-3 py-2.5 text-right font-semibold">Meta</th>
                <th className="px-3 py-2.5 text-right font-semibold">Preço</th>
                <th className="px-3 py-2.5 text-right font-semibold">Receita</th>
                <th className="px-3 py-2.5 text-right font-semibold">Compra</th>
                <th className="px-3 py-2.5 text-right font-semibold">Estoque disponível</th>
                <th className="px-3 py-2.5 text-right font-semibold">Cobertura</th>
                <th className="px-3 py-2.5 text-center font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => {
                const month = row.selectedMonth;
                if (!month) return null;
                const coverage = month.target_qty > 0 ? month.projected_stock / month.target_qty : null;
                const rupture = month.projected_stock < month.target_qty;
                return (
                  <tr key={row.material_id} className={cn("hover:bg-muted/20", rupture && "bg-red-50/40")}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-zinc-900">{row.product_name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{row.product_sku}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(month.consolidated_qty)}</td>
                    <EditableNumberCell
                      value={month.target_qty}
                      disabled={selectedIsPast}
                      onChange={(value) => onUpdateMonth(row.material_id, selectedYear, selectedMonth, { target_qty: value })}
                    />
                    <EditableNumberCell
                      value={month.target_price}
                      disabled={selectedIsPast}
                      step="0.01"
                      currency
                      onChange={(value) => onUpdateMonth(row.material_id, selectedYear, selectedMonth, { target_price: value })}
                    />
                    <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums">{formatCurrency(month.target_qty * month.target_price)}</td>
                    <EditableNumberCell
                      value={month.planned_purchase_qty}
                      disabled={selectedIsPast}
                      onChange={(value) => onUpdateMonth(row.material_id, selectedYear, selectedMonth, { planned_purchase_qty: value })}
                    />
                    <td className={cn("px-3 py-2.5 text-right font-mono font-semibold tabular-nums", rupture ? "text-red-700" : "text-zinc-900")}>{formatNumber(month.projected_stock)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{coverage === null ? "—" : `${coverage.toFixed(1)}x`}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={cn("inline-flex rounded-full px-2 py-1 text-[10px] font-semibold", rupture ? "bg-red-100 text-red-700" : coverage !== null && coverage < 1.5 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700")}>
                        {rupture ? "Ruptura" : coverage !== null && coverage < 1.5 ? "Atenção" : "Coberto"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function OperationMetric({ label, value, icon: Icon, danger = false }: Readonly<{ label: string; value: string; icon: typeof Target; danger?: boolean }>) {
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        {label}
        <Icon className={cn("h-4 w-4", danger ? "text-red-600" : "text-emerald-600")} />
      </div>
      <div className={cn("mt-3 font-mono text-xl font-semibold", danger ? "text-red-700" : "text-zinc-950")}>{value}</div>
    </div>
  );
}

interface EditableNumberCellProps {
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
  step?: string;
  currency?: boolean;
}

function EditableNumberCell({ value, disabled, onChange, step = "1", currency = false }: Readonly<EditableNumberCellProps>) {
  return (
    <td className="px-2 py-2">
      {disabled ? (
        <div className="text-right font-mono tabular-nums">{currency ? formatCurrency(value) : formatNumber(value)}</div>
      ) : (
        <Input
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={(event) => onChange(Math.max(0, Number(event.target.value)))}
          className="ml-auto h-8 w-28 text-right font-mono text-xs"
        />
      )}
    </td>
  );
}
