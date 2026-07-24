"use client";

import React, { useState } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { Save, X } from "lucide-react";

export function Proposal9_DenseFastEntry() {
  const months = MOCK_SOP_DATA[0].months;
  
  // State for the selected cell/month to edit
  const [editing, setEditing] = useState<{
    material_id: number;
    month: number;
    year: number;
    material_name: string;
    current_target: number;
    current_purchase: number;
  } | null>(null);

  const handleCellClick = (row: typeof MOCK_SOP_DATA[0], monthIndex: number) => {
    const m = row.months[monthIndex];
    setEditing({
      material_id: row.material_id,
      month: m.month,
      year: m.year,
      material_name: row.material_name,
      current_target: m.target_qty,
      current_purchase: m.planned_purchase_qty
    });
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs relative">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 9: Densa 5.0 (Edição Focada)
          <span className="text-[10px] font-normal px-2 py-1 bg-teal-100 text-teal-700 rounded-full">Foco: Performance e Limpeza</span>
        </h2>
        <p className="text-slate-500 mt-1">
          A tabela inteira é "read-only" para ser muito rápida e não ter poluição de caixas de input. Ao clicar num mês, um painel flutuante de edição rápida se abre embaixo.
        </p>
      </div>

      <div className="flex-1 overflow-auto pb-24">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-10">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-20 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[250px] min-w-[250px]">
                Produto
              </th>
              {months.map((m, i) => (
                <th key={i} className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-2 text-center" colSpan={4}>
                  Mês {m.month}/{m.year}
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
                {row.months.map((m, i) => {
                  const isLowStock = m.projected_stock < 0;
                  const isSelected = editing?.material_id === row.material_id && editing?.month === m.month;
                  
                  return (
                    <React.Fragment key={i}>
                      <td 
                        className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400 cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-900/20 ${isSelected ? 'ring-2 ring-inset ring-teal-500 bg-teal-50 dark:bg-teal-900/20' : ''}`}
                        onClick={() => handleCellClick(row, i)}
                      >
                        {m.target_qty}
                      </td>
                      <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400 bg-slate-50/50 dark:bg-white/[0.02]">
                        {m.physical_stock}
                      </td>
                      <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-medium bg-slate-50/50 dark:bg-white/[0.02] ${isLowStock ? 'text-red-500' : 'text-slate-800 dark:text-white'}`}>
                        {m.projected_stock}
                      </td>
                      <td 
                        className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-blue-600 font-bold bg-blue-50/30 dark:bg-blue-900/10 cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-900/20 ${isSelected ? 'ring-2 ring-inset ring-teal-500' : ''}`}
                        onClick={() => handleCellClick(row, i)}
                      >
                        {m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Fast Entry Bottom Panel */}
      {editing && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-800 text-white rounded-xl shadow-2xl p-4 flex items-center gap-6 animate-in slide-in-from-bottom-10 fade-in duration-200">
          
          <div className="flex flex-col">
            <span className="text-slate-400 text-xs">Editando:</span>
            <span className="font-bold text-sm max-w-[200px] truncate" title={editing.material_name}>{editing.material_name}</span>
            <span className="text-emerald-400 text-xs font-mono">{editing.month.toString().padStart(2, '0')}/{editing.year}</span>
          </div>

          <div className="h-10 w-px bg-slate-600"></div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-300 w-24 text-right">Meta de Venda</label>
            <input 
              type="number" 
              className="bg-slate-900 border border-slate-600 rounded px-2 py-1 w-20 text-right outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 transition-all"
              defaultValue={editing.current_target}
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-300 w-24 text-right">Compra Plan.</label>
            <input 
              type="number" 
              className="bg-slate-900 border border-slate-600 rounded px-2 py-1 w-20 text-right outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 transition-all"
              defaultValue={editing.current_purchase}
            />
          </div>

          <div className="h-10 w-px bg-slate-600"></div>

          <div className="flex items-center gap-2">
            <button className="bg-teal-500 hover:bg-teal-400 text-slate-900 font-bold px-4 py-1.5 rounded flex items-center gap-2 transition-colors">
              <Save className="w-4 h-4" /> Salvar
            </button>
            <button 
              className="p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white rounded transition-colors"
              onClick={() => setEditing(null)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
