"use client";

import React from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { AlertCircle, CheckCircle2, TrendingDown } from "lucide-react";

export function Proposal4_VisualMatrix() {
  const months = MOCK_SOP_DATA[0].months;

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#0a0a0a]">
      <div className="p-6 shrink-0 bg-white dark:bg-[#111] border-b border-slate-200 dark:border-white/10">
        <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 4: Matriz Visual (Híbrida)
          <span className="text-[10px] font-normal px-2 py-1 bg-amber-100 text-amber-700 rounded-full uppercase tracking-wider">Foco: Identificação de Gargalos</span>
        </h2>
        <p className="text-slate-500 mt-2 text-sm max-w-3xl">
          Mantém a estrutura de tabela, mas substitui o "mar de números" por barras visuais e cores semânticas. Ideal para o gerente bater o olho e achar rapidamente onde vai faltar estoque.
        </p>
      </div>

      <div className="flex-1 overflow-auto p-6">
        <div className="bg-white dark:bg-[#111] rounded-xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-[#1a1a1a] text-slate-500 dark:text-slate-400 font-medium">
              <tr>
                <th className="px-4 py-3 border-b border-r border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1a1a1a] sticky left-0 z-10 min-w-[200px]">
                  Produto
                </th>
                {months.map((m, i) => (
                  <th key={i} className="px-3 py-3 border-b border-slate-200 dark:border-white/10 text-center min-w-[140px]">
                    {m.month.toString().padStart(2, '0')}/2026
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {MOCK_SOP_DATA.map((row) => (
                <tr key={row.material_id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                  <td className="px-4 py-4 border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#111] group-hover:bg-slate-50 dark:group-hover:bg-white/5 sticky left-0 z-10">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{row.material_name}</div>
                    <div className="text-xs text-slate-500 mt-1">{row.material_sku}</div>
                  </td>
                  
                  {row.months.map((m, i) => {
                    const isLowStock = m.projected_stock < 0;
                    const stockRatio = m.physical_stock > 0 ? (m.projected_stock / m.physical_stock) * 100 : 0;
                    const clampedRatio = Math.max(0, Math.min(100, stockRatio));
                    
                    return (
                      <td key={i} className={`px-3 py-2 align-top ${isLowStock ? 'bg-red-50/50 dark:bg-red-950/20' : ''}`}>
                        <div className="flex flex-col h-full gap-2">
                          
                          {/* Stock Health Bar */}
                          <div className="w-full bg-slate-100 dark:bg-white/10 rounded-full h-1.5 mt-1 overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${isLowStock ? 'bg-red-500' : stockRatio < 30 ? 'bg-amber-400' : 'bg-emerald-500'}`}
                              style={{ width: `${isLowStock ? 10 : clampedRatio}%` }}
                            />
                          </div>
                          
                          {/* Key Numbers */}
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-500 dark:text-slate-400" title="Meta Venda">V: {m.target_qty}</span>
                            <span className={`font-semibold ${isLowStock ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-slate-300'}`} title="Estoque Projetado">
                              E: {m.projected_stock}
                            </span>
                          </div>
                          
                          {/* Actions / Purchases */}
                          {m.planned_purchase_qty > 0 ? (
                            <div className="mt-auto pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded text-center">
                              + {m.planned_purchase_qty} unid.
                            </div>
                          ) : isLowStock ? (
                            <div className="mt-auto pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] font-medium text-red-600 dark:text-red-400 flex justify-center items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> Risco
                            </div>
                          ) : (
                            <div className="mt-auto pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] text-slate-400 dark:text-slate-500 flex justify-center items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> OK
                            </div>
                          )}
                          
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
