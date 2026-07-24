"use client";

import React from "react";
import { MOCK_SOP_DATA } from "./SopMockData";

export function Proposal6_DenseHeatmap() {
  const months = MOCK_SOP_DATA[0].months;

  // Helper to calculate heatmap color for stock (green = high stock relative to sales, yellow = tight, red = low/out)
  const getStockColor = (stock: number, target: number) => {
    if (stock < 0) return 'bg-red-500/20 text-red-700 dark:bg-red-500/30 dark:text-red-200';
    if (stock < target * 0.5) return 'bg-orange-500/20 text-orange-700 dark:bg-orange-500/30 dark:text-orange-200';
    if (stock > target * 3) return 'bg-blue-500/20 text-blue-700 dark:bg-blue-500/30 dark:text-blue-200'; // excess stock
    return 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200';
  };

  // Helper to calculate heatmap color for sales (intensity based on volume compared to initial stock as proxy)
  const getSalesColor = (sales: number, base: number) => {
    const ratio = sales / base;
    if (ratio > 0.3) return 'bg-purple-500/20 text-purple-700 dark:bg-purple-500/30 dark:text-purple-200';
    if (ratio > 0.15) return 'bg-purple-500/10 text-purple-700 dark:bg-purple-500/20 dark:text-purple-200';
    return 'text-slate-600 dark:text-slate-400';
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 6: Densa 2.0 (Heatmap)
          <span className="text-[10px] font-normal px-2 py-1 bg-rose-100 text-rose-700 rounded-full">Foco: Identificação Rápida</span>
        </h2>
        <p className="text-slate-500 mt-1">
          A tabela densa original, mas com cores de fundo dinâmicas indicando anomalias (ruptura em vermelho, excesso em azul, picos de venda em roxo).
        </p>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-10">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[250px] min-w-[250px]">
                Produto
              </th>
              {months.map((m, i) => (
                <th key={i} className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-2 text-center" colSpan={4}>
                  {m.month.toString().padStart(2, '0')}/{m.year}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 text-left">
                Métricas
              </th>
              {months.map((m, i) => (
                <React.Fragment key={i}>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Vend.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Estq.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-slate-500 font-medium w-16">Proj.</th>
                  <th className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-blue-600 font-medium w-16 bg-blue-50/30 dark:bg-blue-900/10">Comp.</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {MOCK_SOP_DATA.map((row) => (
              <tr key={row.material_id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 font-medium truncate max-w-[250px]" title={row.material_name}>
                  <div className="flex flex-col">
                    <span className="text-slate-800 dark:text-white truncate">{row.material_name}</span>
                    <span className="text-[10px] text-slate-400">{row.material_sku}</span>
                  </div>
                </td>
                {row.months.map((m, i) => (
                  <React.Fragment key={i}>
                    <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-medium transition-colors ${getSalesColor(m.target_qty, row.initial_stock)}`}>
                      {m.target_qty}
                    </td>
                    <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                      {m.physical_stock}
                    </td>
                    <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-bold transition-colors ${getStockColor(m.projected_stock, m.target_qty)}`}>
                      {m.projected_stock}
                    </td>
                    <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-blue-600 font-bold bg-blue-50/30 dark:bg-blue-900/10">
                      {m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
