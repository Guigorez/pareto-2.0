"use client";

import React, { useState } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { Package, Search, BarChart3 } from "lucide-react";

export function Proposal3_MasterDetail() {
  const [selectedId, setSelectedId] = useState<number>(MOCK_SOP_DATA[0].material_id);
  const [search, setSearch] = useState("");

  const filteredData = MOCK_SOP_DATA.filter(r => 
    r.material_name.toLowerCase().includes(search.toLowerCase()) ||
    r.material_sku.toLowerCase().includes(search.toLowerCase())
  );

  const selectedRow = MOCK_SOP_DATA.find(r => r.material_id === selectedId);

  return (
    <div className="flex h-full bg-slate-50 dark:bg-[#0a0a0a]">
      {/* Master List (Left Sidebar) */}
      <div className="w-80 shrink-0 border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#111] flex flex-col">
        <div className="p-4 border-b border-slate-200 dark:border-white/10">
          <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-3">Produtos</h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Buscar..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-100 dark:bg-white/5 border-none rounded-md text-sm outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
        <div className="flex-1 overflow-auto p-2">
          {filteredData.map(row => (
            <button
              key={row.material_id}
              onClick={() => setSelectedId(row.material_id)}
              className={`w-full text-left p-3 rounded-lg mb-1 transition-colors flex items-start gap-3 ${
                selectedId === row.material_id 
                ? 'bg-emerald-50 dark:bg-emerald-900/20 ring-1 ring-emerald-500/50' 
                : 'hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <div className={`p-2 rounded-md ${selectedId === row.material_id ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-white/10'}`}>
                <Package className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className={`font-medium text-sm truncate ${selectedId === row.material_id ? 'text-emerald-900 dark:text-emerald-100' : 'text-slate-700 dark:text-slate-300'}`}>
                  {row.material_name}
                </div>
                <div className="text-xs text-slate-500 truncate mt-0.5">{row.material_sku}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Detail View (Right Panel) */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="p-6 shrink-0 bg-white dark:bg-[#111] border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-[10px] font-normal px-2 py-1 bg-purple-100 text-purple-700 rounded-full uppercase tracking-wider">Visão 3: Master-Detail</span>
          </div>
          {selectedRow && (
            <>
              <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{selectedRow.material_name}</h1>
              <p className="text-slate-500">{selectedRow.material_sku} &bull; {selectedRow.category}</p>
            </>
          )}
        </div>

        <div className="flex-1 overflow-auto p-6">
          {selectedRow ? (
            <div className="max-w-5xl mx-auto space-y-6">
              
              {/* Fake Chart Area */}
              <div className="bg-white dark:bg-[#111] rounded-xl border border-slate-200 dark:border-white/10 p-6 shadow-sm flex items-center justify-center h-48">
                <div className="flex flex-col items-center text-slate-400">
                  <BarChart3 className="w-8 h-8 mb-2 opacity-50" />
                  <span className="text-sm">Gráfico de Estoque vs Vendas (Simulado)</span>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-white dark:bg-[#111] rounded-xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 dark:bg-[#1a1a1a] text-slate-500 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-white/10">
                      <tr>
                        <th className="px-4 py-3">Período</th>
                        <th className="px-4 py-3 text-right">Meta de Venda</th>
                        <th className="px-4 py-3 text-right">Estoque Físico</th>
                        <th className="px-4 py-3 text-right">Estoque Projetado</th>
                        <th className="px-4 py-3 text-right">Plano de Compras</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {selectedRow.months.map(m => (
                        <tr key={m.month} className="hover:bg-slate-50 dark:hover:bg-white/5">
                          <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                            {m.month.toString().padStart(2, '0')}/2026
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400">
                            <input 
                              type="number" 
                              className="w-24 text-right bg-transparent border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none focus:border-emerald-500"
                              defaultValue={m.target_qty}
                            />
                          </td>
                          <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-400">
                            {m.physical_stock.toLocaleString()}
                          </td>
                          <td className={`px-4 py-3 text-right font-medium ${m.projected_stock < 0 ? 'text-red-500 bg-red-50 dark:bg-red-950/20 rounded' : 'text-slate-800 dark:text-slate-200'}`}>
                            {m.projected_stock.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <input 
                              type="number" 
                              className="w-24 text-right bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 font-medium border border-blue-200 dark:border-blue-800 rounded px-2 py-1 outline-none focus:border-blue-500"
                              defaultValue={m.planned_purchase_qty}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-400">
              Selecione um produto ao lado
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
