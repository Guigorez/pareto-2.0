"use client";

import React from "react";
import { SOPMatrixRow } from "./types";

interface SOPKPIStripProps {
  productsCount: number;
  monthsCount: number;
  rows: SOPMatrixRow[];
}

export function SOPKPIStrip({ productsCount, monthsCount, rows }: SOPKPIStripProps) {
  
  // Calculate totals
  let totalTargets = 0;
  let totalPurchases = 0;
  let totalInitialStock = 0;

  for (const row of rows) {
    totalInitialStock += row.initial_stock;
    for (const m of row.months) {
      totalTargets += m.target_qty;
      totalPurchases += m.planned_purchase_qty;
    }
  }

  const formatNumber = (val: number) => val.toLocaleString('pt-BR');

  const KpiCell = ({ label, value, colorClass = "text-slate-900 dark:text-[#ededed]" }: { label: string, value: string | number, colorClass?: string }) => (
    <div className="flex-1 p-2 border-r border-slate-200 dark:border-white/[0.08] last:border-r-0 transition-colors">
      <div className="text-slate-500 dark:text-white/40 text-[8px] uppercase tracking-wider font-semibold mb-0.5 transition-colors">{label}</div>
      <div className={`text-lg font-mono font-bold transition-colors ${colorClass}`}>{value}</div>
    </div>
  );

  return (
    <div className="flex border border-slate-200 dark:border-white/[0.08] rounded-md bg-white dark:bg-[#0a0a0a] shadow-sm w-full shrink-0 transition-colors">
      <KpiCell label="PRODUTOS" value={productsCount} />
      <KpiCell label="MESES ANALISADOS" value={monthsCount} />
      <KpiCell label="META VENDAS TOTAL" value={formatNumber(totalTargets)} colorClass="text-blue-600 dark:text-[#0070f3]" />
      <KpiCell label="COMPRAS PLANEJADAS" value={formatNumber(totalPurchases)} colorClass="text-emerald-600 dark:text-[#10b981]" />
      <KpiCell label="ESTOQUE INICIAL TOTAL" value={formatNumber(totalInitialStock)} colorClass="text-amber-600 dark:text-[#ededed]" />
    </div>
  );
}
