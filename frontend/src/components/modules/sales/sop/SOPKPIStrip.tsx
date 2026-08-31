"use client";

import React, { useMemo, memo } from "react";
import { Target, ShoppingBag, Boxes, Calendar } from "lucide-react";
import { SOPMatrixRow } from "./types";

interface SOPKPIStripProps {
  productsCount: number;
  monthsCount: number;
  rows: SOPMatrixRow[];
}

export const SOPKPIStrip = memo(function SOPKPIStrip({ productsCount, monthsCount, rows }: SOPKPIStripProps) {
  const { totalTargets, totalPurchases, totalInitialStock, totalProjectedFinalStock } = useMemo(() => {
    let targets = 0;
    let purchases = 0;
    let initial = 0;
    let finalStock = 0;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      initial += row.initial_stock || 0;
      if (row.months && row.months.length > 0) {
        const lastMonth = row.months[row.months.length - 1];
        finalStock += lastMonth.projected_stock || 0;
        for (let m = 0; m < row.months.length; m++) {
          const month = row.months[m];
          targets += month.target_qty || 0;
          purchases += month.planned_purchase_qty || 0;
        }
      }
    }

    return {
      totalTargets: targets,
      totalPurchases: purchases,
      totalInitialStock: initial,
      totalProjectedFinalStock: finalStock,
    };
  }, [rows]);

  const fmt = (val: number) => val.toLocaleString("pt-BR");

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full shrink-0">
      {/* Card 1: Meta de Vendas Total */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-blue-600" />
            Meta de Vendas Total
          </span>
          <span className="text-[10px] font-semibold text-muted-foreground font-mono">
            {monthsCount}m
          </span>
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between">
          <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
            {fmt(totalTargets)}{" "}
            <span className="text-xs font-normal text-muted-foreground font-sans">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Média: {monthsCount > 0 ? fmt(Math.round(totalTargets / monthsCount)) : 0} un/mês
          </p>
        </div>
      </div>

      {/* Card 2: Compras Planejadas */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
            Compras Planejadas
          </span>
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between">
          <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums text-emerald-600 dark:text-emerald-400">
            {fmt(totalPurchases)}{" "}
            <span className="text-xs font-normal text-muted-foreground font-sans">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Reposição projetada no período
          </p>
        </div>
      </div>

      {/* Card 3: Estoque Inicial Consolidado */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Boxes className="w-3.5 h-3.5 text-indigo-600" />
            Estoque Inicial
          </span>
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between">
          <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
            {fmt(totalInitialStock)}{" "}
            <span className="text-xs font-normal text-muted-foreground font-sans">un</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Final projetado: {fmt(totalProjectedFinalStock)} un
          </p>
        </div>
      </div>

      {/* Card 4: Sortimento & Ciclo */}
      <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-purple-600" />
            Sortimento Ativo
          </span>
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between">
          <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
            {productsCount}{" "}
            <span className="text-xs font-normal text-muted-foreground font-sans">produtos</span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1 font-mono">
            Horizonte de {monthsCount} meses
          </p>
        </div>
      </div>
    </div>
  );
});
