"use client";

import React from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { Package, ArrowRight, AlertTriangle } from "lucide-react";

export function Proposal5_Cards() {
  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-[#0a0a0a]">
      <div className="p-6 shrink-0 bg-white dark:bg-[#111] border-b border-slate-200 dark:border-white/10">
        <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 5: Cards Horizontais
          <span className="text-[10px] font-normal px-2 py-1 bg-pink-100 text-pink-700 rounded-full uppercase tracking-wider">Foco: Design Limpo e Moderno</span>
        </h2>
        <p className="text-slate-500 mt-2 text-sm max-w-3xl">
          Foge totalmente do modelo de tabela. Cada produto vira um card próprio, com a linha do tempo (meses) correndo horizontalmente dentro dele. Excelente para menos produtos ou quando a clareza é prioridade número 1.
        </p>
      </div>

      <div className="flex-1 overflow-auto p-6 space-y-6">
        {MOCK_SOP_DATA.map((row) => (
          <div key={row.material_id} className="bg-white dark:bg-[#111] rounded-2xl border border-slate-200 dark:border-white/10 shadow-sm overflow-hidden flex flex-col">
            
            {/* Card Header */}
            <div className="bg-slate-50 dark:bg-[#1a1a1a] p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">{row.material_name}</h3>
                  <p className="text-xs text-slate-500">{row.material_sku} &bull; {row.category}</p>
                </div>
              </div>
              <div className="flex gap-6 text-sm">
                <div className="flex flex-col items-end">
                  <span className="text-slate-500 text-xs uppercase tracking-wider font-semibold">Estoque Inicial</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">{row.initial_stock.toLocaleString()} un</span>
                </div>
              </div>
            </div>

            {/* Card Body (Horizontal Timeline) */}
            <div className="p-4 overflow-x-auto">
              <div className="flex gap-2 min-w-max">
                {row.months.map((m) => {
                  const isLowStock = m.projected_stock < 0;
                  
                  return (
                    <div key={m.month} className={`w-36 shrink-0 rounded-xl border p-3 flex flex-col ${isLowStock ? 'bg-red-50/50 border-red-200 dark:bg-red-950/20 dark:border-red-900/50' : 'bg-white dark:bg-[#111] border-slate-200 dark:border-white/10'}`}>
                      
                      {/* Month Header */}
                      <div className="text-center pb-2 border-b border-slate-100 dark:border-white/5 mb-2">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                          Mês {m.month.toString().padStart(2, '0')}
                        </span>
                      </div>
                      
                      {/* Metrics */}
                      <div className="flex-1 flex flex-col gap-2 text-sm">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 text-xs">Venda</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{m.target_qty}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 text-xs">Físico</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{m.physical_stock}</span>
                        </div>
                        
                        <div className="mt-1 pt-1 border-t border-slate-100 dark:border-white/5 flex justify-between items-center">
                          <span className="text-slate-600 dark:text-slate-400 text-xs font-semibold">Projetado</span>
                          <span className={`font-bold ${isLowStock ? 'text-red-500' : 'text-slate-800 dark:text-white'}`}>
                            {m.projected_stock}
                          </span>
                        </div>
                      </div>

                      {/* Action Area */}
                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/5">
                        {m.planned_purchase_qty > 0 ? (
                          <div className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-bold py-1.5 px-2 rounded flex items-center justify-center gap-1">
                            + {m.planned_purchase_qty} comprar
                          </div>
                        ) : isLowStock ? (
                          <div className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 text-xs font-bold py-1.5 px-2 rounded flex items-center justify-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Faltará
                          </div>
                        ) : (
                          <div className="text-slate-300 dark:text-slate-600 text-xs font-medium py-1.5 px-2 text-center">
                            -
                          </div>
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>
            </div>
            
          </div>
        ))}
      </div>
    </div>
  );
}
