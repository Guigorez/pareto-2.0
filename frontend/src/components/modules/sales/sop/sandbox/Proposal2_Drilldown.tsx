"use client";

import React, { useState } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { ChevronDown, ChevronRight, Package, TrendingUp, ShoppingCart } from "lucide-react";

export function Proposal2_Drilldown() {
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  const toggleRow = (id: number) => {
    const newSet = new Set(expandedRows);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setExpandedRows(newSet);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#0a0a0a]">
      <div className="p-6 shrink-0 bg-white dark:bg-[#111] border-b border-slate-200 dark:border-white/10">
        <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 2: Expansível (Drill-down)
          <span className="text-[10px] font-normal px-2 py-1 bg-emerald-100 text-emerald-700 rounded-full uppercase tracking-wider">Foco: Limpeza Visual</span>
        </h2>
        <p className="text-slate-500 mt-2 text-sm max-w-3xl">
          Nesta visão, a tela inicial exibe apenas um resumo anual de cada produto. O usuário clica na linha para expandir e ver os detalhes mês a mês. Isso reduz a carga cognitiva inicial.
        </p>
      </div>

      <div className="flex-1 overflow-auto p-6">
        <div className="bg-white dark:bg-[#111] rounded-xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-[#1a1a1a] text-slate-500 dark:text-slate-400 font-medium">
              <tr>
                <th className="px-4 py-3 w-10"></th>
                <th className="px-4 py-3">Produto</th>
                <th className="px-4 py-3 text-right">Estoque Inicial</th>
                <th className="px-4 py-3 text-right">Total Vendas (Ano)</th>
                <th className="px-4 py-3 text-right">Total Compras (Ano)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {MOCK_SOP_DATA.map((row) => {
                const isExpanded = expandedRows.has(row.material_id);
                const totalSales = row.months.reduce((acc, m) => acc + m.target_qty, 0);
                const totalPurchases = row.months.reduce((acc, m) => acc + m.planned_purchase_qty, 0);

                return (
                  <React.Fragment key={row.material_id}>
                    <tr 
                      className={`hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer transition-colors ${isExpanded ? 'bg-slate-50 dark:bg-white/5' : ''}`}
                      onClick={() => toggleRow(row.material_id)}
                    >
                      <td className="px-4 py-4 text-slate-400">
                        {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{row.material_name}</div>
                        <div className="text-xs text-slate-500 mt-1">{row.material_sku} &bull; {row.category}</div>
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-slate-600 dark:text-slate-400">
                        {row.initial_stock.toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-slate-600 dark:text-slate-400">
                        {totalSales.toLocaleString()}
                      </td>
                      <td className="px-4 py-4 text-right font-medium text-blue-600 dark:text-blue-400">
                        {totalPurchases.toLocaleString()}
                      </td>
                    </tr>
                    
                    {isExpanded && (
                      <tr>
                        <td colSpan={5} className="p-0 border-b-2 border-slate-200 dark:border-white/10">
                          <div className="bg-slate-50 dark:bg-black/50 p-6 shadow-inner">
                            <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                              <Package className="w-4 h-4" /> Detalhamento Mensal - 2026
                            </h4>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs bg-white dark:bg-[#111] rounded-lg border border-slate-200 dark:border-white/10">
                                <thead>
                                  <tr className="bg-slate-100 dark:bg-[#1a1a1a]">
                                    <th className="p-2 text-left text-slate-500 border-b border-slate-200 dark:border-white/10">Mês</th>
                                    <th className="p-2 text-right text-slate-500 border-b border-slate-200 dark:border-white/10">Venda Meta</th>
                                    <th className="p-2 text-right text-slate-500 border-b border-slate-200 dark:border-white/10">Estoque Fís.</th>
                                    <th className="p-2 text-right text-slate-500 border-b border-slate-200 dark:border-white/10">Estoque Proj.</th>
                                    <th className="p-2 text-right text-slate-500 border-b border-slate-200 dark:border-white/10">Compras</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                                  {row.months.map(m => (
                                    <tr key={m.month} className="hover:bg-slate-50 dark:hover:bg-white/5">
                                      <td className="p-2 font-medium">{m.month.toString().padStart(2, '0')}/2026</td>
                                      <td className="p-2 text-right">{m.target_qty}</td>
                                      <td className="p-2 text-right">{m.physical_stock}</td>
                                      <td className={`p-2 text-right font-medium ${m.projected_stock < 0 ? 'text-red-500' : ''}`}>
                                        {m.projected_stock}
                                      </td>
                                      <td className="p-2 text-right font-bold text-blue-600">
                                        {m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
