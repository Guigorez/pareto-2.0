"use client";

import React, { useMemo, memo } from "react";
import { Target, ShoppingBag, Boxes, Calendar, Ship } from "lucide-react";
import { SOPMatrixRow } from "./types";
import { 
  getProductCbmMetrics, 
  CONTAINER_40HC_CAPACITY_CBM 
} from "./cbm-constants";

interface SOPKPIStripProps {
  productsCount: number;
  monthsCount: number;
  rows: SOPMatrixRow[];
}

export const SOPKPIStrip = memo(function SOPKPIStrip({ productsCount, monthsCount, rows }: SOPKPIStripProps) {
  const { totalTargets, totalPurchases, totalPurchasesCbm, totalContainers40hc, totalInitialStock, totalProjectedFinalStock } = useMemo(() => {
    let targets = 0;
    let purchases = 0;
    let purchasesCbm = 0;
    let initial = 0;
    let finalStock = 0;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      initial += row.initial_stock || 0;
      const cbmMetrics = getProductCbmMetrics(row.material_id, row.product_sku, row.product_name, row.unit_cbm, row.units_per_pallet);
      if (row.months && row.months.length > 0) {
        const lastMonth = row.months[row.months.length - 1];
        finalStock += lastMonth.projected_stock || 0;
        for (let m = 0; m < row.months.length; m++) {
          const month = row.months[m];
          targets += month.target_qty || 0;
          const pQty = month.planned_purchase_qty || 0;
          purchases += pQty;
          purchasesCbm += pQty * cbmMetrics.unitCbm;
        }
      }
    }

    return {
      totalTargets: targets,
      totalPurchases: purchases,
      totalPurchasesCbm: purchasesCbm,
      totalContainers40hc: purchasesCbm / CONTAINER_40HC_CAPACITY_CBM,
      totalInitialStock: initial,
      totalProjectedFinalStock: finalStock,
    };
  }, [rows]);

  const fmt = (val: number) => val.toLocaleString("pt-BR");

  return (
    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5 w-full items-stretch">
      {/* Card 1: Meta de Vendas Total */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-xl p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-1 shrink-0 mb-2">
          <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Meta de Vendas Total</span>
          <span className="inline-flex items-center text-[10px] font-bold text-muted-foreground bg-muted/40 px-1.5 py-0.5 rounded-md border border-border">
            {monthsCount}m
          </span>
        </div>
        <div className="flex-1 flex flex-col justify-between">
          <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
            {fmt(totalTargets)} <span className="text-sm font-normal text-muted-foreground">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
            Média: {monthsCount > 0 ? fmt(Math.round(totalTargets / monthsCount)) : 0} un/mês
          </p>
        </div>
      </div>

      {/* Card 2: Compras Planejadas */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-xl p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-1 shrink-0 mb-2">
          <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Compras Planejadas</span>
          <span className="inline-flex items-center text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40 font-mono">
            {totalPurchasesCbm > 0 ? `${totalPurchasesCbm.toFixed(1)} m³` : "Reposição"}
          </span>
        </div>
        <div className="flex-1 flex flex-col justify-between">
          <div className="text-lg sm:text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-display tabular-nums break-words">
            {fmt(totalPurchases)} <span className="text-sm font-normal text-muted-foreground">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
            {totalContainers40hc > 0
              ? `≈ ${totalContainers40hc.toFixed(1)} contêineres 40HC (65 m³)`
              : "Reposição projetada no período"}
          </p>
        </div>
      </div>

      {/* Card 3: Estoque Inicial Consolidado */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-xl p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-1 shrink-0 mb-2">
          <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Estoque Inicial</span>
          <span className="inline-flex items-center text-[10px] font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded-md border border-indigo-200/60 dark:border-indigo-800/40">
            Base
          </span>
        </div>
        <div className="flex-1 flex flex-col justify-between">
          <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
            {fmt(totalInitialStock)} <span className="text-sm font-normal text-muted-foreground">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
            Final projetado: {fmt(totalProjectedFinalStock)} un
          </p>
        </div>
      </div>

      {/* Card 4: Sortimento & Ciclo */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-xl p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-1 shrink-0 mb-2">
          <span className="text-[11px] sm:text-xs leading-tight font-medium text-muted-foreground">Sortimento Ativo</span>
          <span className="inline-flex items-center text-[10px] font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded-md border border-purple-200/60 dark:border-purple-800/40">
            Catálogo
          </span>
        </div>
        <div className="flex-1 flex flex-col justify-between">
          <div className="text-lg sm:text-2xl font-bold tracking-tight text-foreground font-display tabular-nums break-words">
            {productsCount} <span className="text-sm font-normal text-muted-foreground">produtos</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
            Horizonte de {monthsCount} meses
          </p>
        </div>
      </div>
    </div>
  );
});
