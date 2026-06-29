"use client";

import React, { useMemo } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPMatrixRow, SOPMonthData } from "./types";

interface SOPTableProps {
  rows: SOPMatrixRow[];
  searchTerm: string;
  onRemoveProduct: (materialId: number) => void;
  onUpdateMonth: (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => void;
}

export function SOPTable({ rows, searchTerm, onRemoveProduct, onUpdateMonth }: SOPTableProps) {
  
  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const lower = searchTerm.toLowerCase();
    return rows.filter(r => 
      r.product_name.toLowerCase().includes(lower) || 
      r.product_sku.toLowerCase().includes(lower)
    );
  }, [rows, searchTerm]);

  if (rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white dark:bg-[#000000] p-12 text-center transition-colors">
        <div className="text-[11px] font-mono text-slate-400 dark:text-white/50 uppercase tracking-widest transition-colors">
          Nenhum produto adicionado a esta aba.
        </div>
      </div>
    );
  }

  if (filteredRows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white dark:bg-[#000000] p-12 text-center transition-colors">
        <div className="text-[11px] font-mono text-slate-400 dark:text-white/50 uppercase tracking-widest transition-colors">
          Nenhum produto encontrado para a busca "{searchTerm}".
        </div>
      </div>
    );
  }

  const months = rows[0].months;

  const formatMonth = (y: number, m: number) => {
    const monthNames = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
    return `${monthNames[m - 1]}/${y.toString().slice(2)}`;
  };

  const handleTargetChange = (materialId: number, year: number, month: number, value: string) => {
    const val = parseInt(value) || 0;
    onUpdateMonth(materialId, year, month, { target_qty: val });
  };

  const handlePurchaseChange = (materialId: number, year: number, month: number, value: string) => {
    const val = parseInt(value) || 0;
    onUpdateMonth(materialId, year, month, { planned_purchase_qty: val });
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden bg-white dark:bg-[#000000] relative w-full scroll-smooth transition-colors">
      <div className="min-w-max">
        
        {/* Table Header */}
        <div className="flex border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505] text-[9px] font-bold uppercase tracking-widest text-slate-500 dark:text-white/40 sticky top-0 z-20 shadow-sm transition-colors">
          <div className="sticky left-0 z-30 w-[140px] shrink-0 p-2 border-r border-slate-200 dark:border-white/[0.08] flex items-center bg-slate-50 dark:bg-[#050505] transition-colors">
            Produto
          </div>
          
          {months.map((m) => (
            <div key={`${m.year}-${m.month}`} className="w-[85px] shrink-0 p-2 border-r border-slate-200 dark:border-white/[0.08] text-center relative font-semibold text-slate-600 dark:text-white/40 transition-colors">
              {formatMonth(m.year, m.month)}
            </div>
          ))}
        </div>

        {/* Table Body */}
        <div className="flex flex-col">
          {filteredRows.map((row) => (
            <div key={row.material_id} className="flex border-b border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors group">
              
              {/* Product Info (Sticky Left) */}
              <div className="sticky left-0 z-10 w-[140px] shrink-0 p-2 border-r border-slate-200 dark:border-white/5 flex flex-col justify-center bg-white dark:bg-[#0a0a0a] group-hover:bg-slate-50 dark:group-hover:bg-[#0a0a0a] transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex flex-col pr-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-[#ededed] break-words line-clamp-3 leading-tight" title={row.product_name}>{row.product_name}</span>
                    <span className="text-[10px] text-slate-500 dark:text-white/40 font-mono mt-0.5">SKU: {row.product_sku}</span>
                  </div>
                  <button 
                    onClick={() => onRemoveProduct(row.material_id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded transition-all shrink-0"
                    title="Remover da Aba"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Data Columns */}
              {row.months.map((m) => {
                const today = new Date();
                const isCurrent = m.year === today.getFullYear() && m.month === today.getMonth() + 1;
                const isPast = (m.year < today.getFullYear()) || (m.year === today.getFullYear() && m.month < today.getMonth() + 1);
                const isRuptura = m.projected_stock < 0;
                
                return (
                  <div key={`${row.material_id}-${m.year}-${m.month}`} className={cn(
                    "w-[85px] shrink-0 border-r border-slate-200 dark:border-white/5 p-1 flex flex-col gap-0.5 relative transition-colors",
                    isPast && "bg-slate-50/50 dark:bg-white/[0.02]"
                  )}>

                    {/* META */}
                    <div className="flex items-center justify-between px-1 py-0.5 bg-slate-100 dark:bg-white/[0.03] rounded transition-colors">
                      <span className="text-[8px] text-slate-500 dark:text-white/30 font-semibold tracking-wider leading-none mt-0.5 transition-colors">META</span>
                      {isPast ? (
                        <span className="text-[10px] font-mono text-slate-500 dark:text-[#ededed]">{m.consolidated_qty}</span>
                      ) : (
                        <input
                          type="number"
                          value={m.target_qty || ''}
                          onChange={(e) => handleTargetChange(row.material_id, m.year, m.month, e.target.value)}
                          className="w-9 text-right bg-transparent text-[10px] font-mono text-slate-900 dark:text-[#ededed] outline-none focus:bg-white dark:focus:bg-transparent focus:ring-1 focus:ring-slate-300 dark:focus:ring-white/30 rounded transition-all leading-none"
                          placeholder="0"
                        />
                      )}
                    </div>
                    
                    {/* PROJ */}
                    <div className="flex items-center justify-between px-1 py-0.5">
                      <span className="text-[8px] text-slate-400 dark:text-white/30 font-semibold tracking-wider leading-none transition-colors">PROJ</span>
                      <span className={cn(
                        "text-[10px] font-mono font-bold leading-none",
                        isRuptura ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-white/70"
                      )}>
                        {m.projected_stock}
                      </span>
                    </div>

                    {/* COMPRA */}
                    <div className="flex items-center justify-between px-1 py-0.5 bg-white dark:bg-white/[0.03] rounded border border-slate-200 dark:border-white/10 shadow-sm focus-within:ring-1 focus-within:ring-blue-500 dark:focus-within:ring-[#0070f3] focus-within:border-blue-500 dark:focus-within:border-[#0070f3] transition-all">
                      <span className="text-[8px] text-blue-600 dark:text-[#0070f3] font-bold tracking-wider leading-none mt-0.5 transition-colors">COMP</span>
                      {isPast ? (
                        <span className="text-[10px] font-mono text-slate-400 dark:text-[#0070f3]/70">{m.planned_purchase_qty || 0}</span>
                      ) : (
                        <input
                          type="number"
                          value={m.planned_purchase_qty || ''}
                          onChange={(e) => handlePurchaseChange(row.material_id, m.year, m.month, e.target.value)}
                          className="w-9 text-right bg-transparent text-[10px] font-mono text-slate-900 dark:text-[#0070f3] outline-none leading-none"
                          placeholder="0"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
