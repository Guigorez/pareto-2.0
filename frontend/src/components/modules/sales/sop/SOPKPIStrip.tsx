"use client";

import React, { useMemo, memo } from "react";
import { KpiCard, KpiGrid } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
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
    <KpiGrid cols={4} className="mb-0">
      <KpiCard
        title="Meta de Vendas Total"
        value={
          <>
            {fmt(totalTargets)} <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">un</span>
          </>
        }
        badge={
          <Badge variant="zinc" size="xs" className="font-mono">
            {monthsCount}m
          </Badge>
        }
        subtitle={`Média: ${monthsCount > 0 ? fmt(Math.round(totalTargets / monthsCount)) : 0} un/mês`}
      />

      <KpiCard
        title="Compras Planejadas"
        value={
          <span className="text-emerald-600 dark:text-emerald-400">
            {fmt(totalPurchases)} <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">un</span>
          </span>
        }
        badge={
          <Badge variant="emerald" size="xs" className="font-mono">
            {totalPurchasesCbm > 0 ? `${totalPurchasesCbm.toFixed(1)} m³` : "Reposição"}
          </Badge>
        }
        subtitle={
          totalContainers40hc > 0
            ? `≈ ${totalContainers40hc.toFixed(1)} contêineres 40HC (65 m³)`
            : "Reposição projetada no período"
        }
      />

      <KpiCard
        title="Estoque Inicial"
        value={
          <>
            {fmt(totalInitialStock)} <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">un</span>
          </>
        }
        badge={
          <Badge variant="indigo" size="xs">
            Base
          </Badge>
        }
        subtitle={`Final projetado: ${fmt(totalProjectedFinalStock)} un`}
      />

      <KpiCard
        title="Sortimento Ativo"
        value={
          <>
            {productsCount} <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">produtos</span>
          </>
        }
        badge={
          <Badge variant="zinc" size="xs">
            Catálogo
          </Badge>
        }
        subtitle={`Horizonte de ${monthsCount} meses`}
      />
    </KpiGrid>
  );
});
