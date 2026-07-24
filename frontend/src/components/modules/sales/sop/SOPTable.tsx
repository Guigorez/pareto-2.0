"use client";

import React, { useState, useMemo } from "react";
import { Trash2, ArrowUp, ArrowDown, ArrowRightLeft, GripVertical, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPMatrixRow, SOPMonthData, SOPSheet } from "./types";

interface SOPTableProps {
  rows: SOPMatrixRow[];
  searchTerm: string;
  sheets?: SOPSheet[];
  activeSheetId?: number;
  onRemoveProduct: (materialId: number) => void;
  onUpdateMonth: (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => void;
  onReorderProducts?: (newOrderedIds: number[]) => void;
  onMoveProductToSheet?: (materialId: number, targetSheetId: number) => void;
  onAddMonth?: () => void;
  onRemoveMonth?: () => void;
}

export function SOPTable({ 
  rows, 
  searchTerm, 
  sheets,
  activeSheetId,
  onRemoveProduct, 
  onUpdateMonth,
  onReorderProducts,
  onMoveProductToSheet,
  onAddMonth,
  onRemoveMonth
}: SOPTableProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const lower = searchTerm.toLowerCase();
    return rows.filter(r => 
      r.product_name.toLowerCase().includes(lower) || 
      r.product_sku.toLowerCase().includes(lower)
    );
  }, [rows, searchTerm]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex || !onReorderProducts) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    const updatedRows = [...rows];
    const [draggedItem] = updatedRows.splice(draggedIndex, 1);
    updatedRows.splice(targetIndex, 0, draggedItem);
    
    onReorderProducts(updatedRows.map(r => r.material_id));
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0 || !onReorderProducts) return;
    const newRows = [...rows];
    const temp = newRows[index];
    newRows[index] = newRows[index - 1];
    newRows[index - 1] = temp;
    onReorderProducts(newRows.map(r => r.material_id));
  };

  const handleMoveDown = (index: number) => {
    if (index >= rows.length - 1 || !onReorderProducts) return;
    const newRows = [...rows];
    const temp = newRows[index];
    newRows[index] = newRows[index + 1];
    newRows[index + 1] = temp;
    onReorderProducts(newRows.map(r => r.material_id));
  };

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
    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    return `${monthNames[m - 1]} de ${y}`;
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
      <table className="w-max min-w-full border-collapse text-[11px]">
        <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-20">
          <tr>
            <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[280px] min-w-[280px]">
              Produto
            </th>
            {months.map((m, i) => {
              const isLast = i === months.length - 1;
              const isEven = i % 2 === 0;
              return (
                <th 
                  key={i} 
                  className={cn(
                    "border-b border-r-2 border-slate-300 dark:border-white/20 px-2 py-2 text-center text-slate-700 dark:text-slate-300 group/month relative font-semibold",
                    isEven ? "bg-white dark:bg-[#111116]" : "bg-slate-100/70 dark:bg-[#181c27]"
                  )} 
                  colSpan={4}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>{formatMonth(m.year, m.month)}</span>
                    {isLast && onRemoveMonth && months.length > 1 && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onRemoveMonth(); }}
                        className="opacity-0 group-hover/month:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 rounded transition-all absolute right-1"
                        title="Excluir este último mês"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </th>
              );
            })}
            {onAddMonth && (
              <th 
                rowSpan={2} 
                onClick={onAddMonth}
                className="border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-center text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-colors whitespace-nowrap align-middle"
                title="Adicionar próximo mês ao planejamento"
              >
                <div className="flex items-center justify-center gap-1">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Mês</span>
                </div>
              </th>
            )}
          </tr>
          <tr>
            <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 p-0"></th>
            {months.map((m, i) => {
              const today = new Date();
              const isPast = (m.year < today.getFullYear()) || (m.year === today.getFullYear() && m.month < today.getMonth() + 1);
              const isEven = i % 2 === 0;
              const headerBg = isEven ? "bg-white dark:bg-[#111116]" : "bg-slate-100/70 dark:bg-[#181c27]";
              return (
                <React.Fragment key={`sub-${i}`}>
                  <th className={cn("border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center text-[8.5px] text-slate-400 dark:text-slate-500 font-medium w-[70px] min-w-[70px] max-w-[70px]", headerBg)}>
                    {isPast ? "Vendas" : "Meta"}
                  </th>
                  <th className={cn("border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center text-[8.5px] text-slate-400 dark:text-slate-500 font-medium w-[70px] min-w-[70px] max-w-[70px]", headerBg)}>Projeção</th>
                  <th className={cn("border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center text-[8.5px] text-slate-400 dark:text-slate-500 font-medium w-[70px] min-w-[70px] max-w-[70px]", headerBg)}>Estoque</th>
                  <th className={cn("border-b border-r-2 border-slate-300 dark:border-white/20 px-1 py-1 text-center text-[8.5px] text-slate-400 dark:text-slate-500 font-medium w-[70px] min-w-[70px] max-w-[70px]", headerBg)}>Compras</th>
                </React.Fragment>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {filteredRows.map((row, index) => (
            <tr 
              key={row.material_id} 
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              onDragEnd={handleDragEnd}
              className={cn(
                "hover:bg-blue-50/30 dark:hover:bg-white/5 transition-colors group",
                draggedIndex === index && "opacity-30 bg-blue-50/50 dark:bg-blue-900/20",
                dragOverIndex === index && draggedIndex !== index && "border-t-2 border-blue-500 dark:border-blue-400"
              )}
            >
              <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-[#0a0a0a] dark:group-hover:bg-[#111] z-10 border-b border-r border-slate-200 dark:border-white/10 pl-2 pr-2 py-1 font-medium max-w-[280px]">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {onReorderProducts && !searchTerm.trim() && (
                      <div 
                        draggable
                        onDragStart={(e) => handleDragStart(e, index)}
                        className="cursor-grab active:cursor-grabbing p-1 text-slate-300 group-hover:text-slate-600 dark:text-white/20 dark:group-hover:text-white/70 hover:bg-slate-100 dark:hover:bg-white/10 rounded transition-colors shrink-0"
                        title="Segure para arrastar e reordenar"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div className="flex flex-col overflow-hidden min-w-0 flex-1">
                      <span className="text-slate-800 dark:text-white truncate text-xs font-semibold" title={row.product_name}>{row.product_name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{row.product_sku}</span>
                    </div>
                  </div>
                  
                  <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                    {onMoveProductToSheet && sheets && sheets.length > 1 && (
                      <div className="relative cursor-pointer">
                        <select
                          onChange={(e) => {
                            const targetId = parseInt(e.target.value);
                            if (targetId) onMoveProductToSheet(row.material_id, targetId);
                          }}
                          value=""
                          className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10 text-xs"
                          title="Mover para outra aba"
                        >
                          <option value="" disabled>Mover para aba...</option>
                          {sheets.filter(s => s.id !== activeSheetId).map(s => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                        <div className="p-1 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded transition-all">
                          <ArrowRightLeft className="w-3 h-3" />
                        </div>
                      </div>
                    )}

                    <button 
                      onClick={(e) => { e.stopPropagation(); onRemoveProduct(row.material_id); }}
                      className="p-1 text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded transition-all"
                      title="Remover da Aba"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </td>
              {row.months.map((m, i) => {
                const today = new Date();
                const isPast = (m.year < today.getFullYear()) || (m.year === today.getFullYear() && m.month < today.getMonth() + 1);
                const targetSales = isPast ? m.consolidated_qty : m.target_qty;
                const stock = m.physical_stock;

                const isRupture = (targetSales > 0 || stock !== 0) && stock < targetSales;
                const isEven = i % 2 === 0;
                
                const cellBg = isEven 
                  ? "bg-white dark:bg-transparent" 
                  : "bg-slate-50/70 dark:bg-white/[0.03]";

                return (
                  <React.Fragment key={i}>
                    {/* META / VENDAS */}
                    <td className={cn(
                      "border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center font-bold focus-within:ring-1 focus-within:ring-slate-300 dark:focus-within:ring-white/30 w-[70px] min-w-[70px] max-w-[70px] text-slate-800 dark:text-slate-200",
                      cellBg,
                      isPast && "text-slate-600 dark:text-slate-400"
                    )}>
                      {isPast ? (
                        <span className="font-bold">{m.consolidated_qty}</span>
                      ) : (
                        <input
                          type="number"
                          value={m.target_qty || ''}
                          onChange={(e) => handleTargetChange(row.material_id, m.year, m.month, e.target.value)}
                          className="w-full text-center bg-transparent outline-none font-bold text-slate-800 dark:text-slate-200"
                          placeholder="0"
                        />
                      )}
                    </td>
                    
                    {/* PROJECAO VENDA (readonly) */}
                    <td className={cn(
                      "border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center font-normal w-[70px] min-w-[70px] max-w-[70px] text-slate-400 dark:text-slate-500",
                      cellBg
                    )}>
                      {m.forecast_qty > 0 ? m.forecast_qty : '-'}
                    </td>
                    
                    {/* ESTOQUE (readonly - Saldo Calculado) */}
                    <td className={cn(
                      "border-b border-r border-slate-200 dark:border-white/10 px-1 py-1 text-center font-semibold w-[70px] min-w-[70px] max-w-[70px]",
                      cellBg,
                      isRupture ? "text-rose-600 dark:text-rose-400 font-bold" : "text-slate-700 dark:text-slate-300"
                    )}>
                      {m.projected_stock}
                    </td>
                    
                    {/* COMPRAS */}
                    <td className={cn(
                      "border-b border-r-2 border-slate-300 dark:border-white/20 px-1 py-1 text-center font-normal focus-within:ring-1 focus-within:ring-slate-300 dark:focus-within:ring-white/30 w-[70px] min-w-[70px] max-w-[70px] text-slate-400 dark:text-slate-500",
                      cellBg
                    )}>
                       {isPast ? (
                         <span>{m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}</span>
                       ) : (
                        <input
                          type="number"
                          value={m.planned_purchase_qty || ''}
                          onChange={(e) => handlePurchaseChange(row.material_id, m.year, m.month, e.target.value)}
                          className="w-full text-center bg-transparent outline-none text-slate-400 dark:text-slate-500 placeholder:text-slate-300 dark:placeholder:text-slate-700"
                          placeholder="-"
                        />
                       )}
                    </td>
                  </React.Fragment>
                );
              })}
              {onAddMonth && (
                <td className="border-b border-r border-slate-100 dark:border-white/5 bg-slate-50/30 dark:bg-white/[0.01]"></td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
