"use client";

import React, { useState, useMemo } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { ChevronDown, ChevronRight, Folder, AlertTriangle } from "lucide-react";

export function Proposal10_GroupedHeatmap() {
  const months = MOCK_SOP_DATA[0].months;
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const groupedData = useMemo(() => {
    const map = new Map<string, typeof MOCK_SOP_DATA>();
    MOCK_SOP_DATA.forEach(row => {
      const g = map.get(row.category) || [];
      g.push(row);
      map.set(row.category, g);
    });
    return Array.from(map.entries());
  }, []);

  const toggleGroup = (cat: string) => {
    const newSet = new Set(collapsedGroups);
    if (newSet.has(cat)) newSet.delete(cat);
    else newSet.add(cat);
    setCollapsedGroups(newSet);
  };

  const getStockColor = (stock: number, target: number) => {
    if (stock < 0) return 'bg-red-500/20 text-red-700 dark:bg-red-500/30 dark:text-red-200';
    if (stock < target * 0.5) return 'bg-orange-500/20 text-orange-700 dark:bg-orange-500/30 dark:text-orange-200';
    return 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-200';
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 10: Agrupamento + Heatmap
          <span className="text-[10px] font-normal px-2 py-1 bg-red-100 text-red-700 rounded-full">Foco: Gestão de Exceções</span>
        </h2>
        <p className="text-slate-500 mt-1">
          A Categoria alerta visualmente se há algum problema grave (vermelho) dentro dela. Ao abrir, o heatmap indica exatamente qual produto e em qual mês.
        </p>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-20">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[280px] min-w-[280px]">
                Produto
              </th>
              {months.map((m, i) => (
                <th key={i} className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-2 text-center" colSpan={4}>
                  Mês {m.month}/{m.year}
                </th>
              ))}
            </tr>
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 px-3 py-1 text-left">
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
            {groupedData.map(([category, rows]) => {
              const isCollapsed = collapsedGroups.has(category);
              
              // Check if category has any severe stockouts to color the header row
              const categoryHasStockout = rows.some(r => r.months.some(m => m.projected_stock < 0));

              return (
                <React.Fragment key={category}>
                  {/* Category Header Row */}
                  <tr 
                    className={`${categoryHasStockout ? 'bg-red-50 dark:bg-red-950/30' : 'bg-slate-100 dark:bg-white/10'} cursor-pointer hover:opacity-80 transition-opacity`}
                    onClick={() => toggleGroup(category)}
                  >
                    <td className={`sticky left-0 z-10 border-b border-r border-slate-300 dark:border-white/20 px-2 py-2 font-bold flex items-center gap-2 ${categoryHasStockout ? 'bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300' : 'bg-slate-100 dark:bg-[#1a1a1a] text-slate-800 dark:text-white'}`}>
                      {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      <Folder className="w-4 h-4 opacity-70" />
                      {category} 
                      {categoryHasStockout && <AlertTriangle className="w-4 h-4 text-red-500 ml-auto" />}
                    </td>
                    {months.map((m, i) => {
                      // Sum for category
                      const sumSales = rows.reduce((acc, r) => acc + r.months[i].target_qty, 0);
                      const sumPurchases = rows.reduce((acc, r) => acc + r.months[i].planned_purchase_qty, 0);
                      
                      // Check stockout specifically in this month
                      const monthHasStockout = rows.some(r => r.months[i].projected_stock < 0);
                      
                      return (
                        <React.Fragment key={i}>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right font-bold text-slate-700 dark:text-slate-300">
                            {sumSales}
                          </td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-slate-400">-</td>
                          <td className={`border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right ${monthHasStockout ? 'bg-red-500/20 text-red-700 dark:bg-red-500/40 dark:text-red-200' : 'text-slate-400'}`}>
                            {monthHasStockout ? 'ALERTA' : '-'}
                          </td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-blue-700 dark:text-blue-400 font-bold bg-blue-100/50 dark:bg-blue-900/30">
                            {sumPurchases > 0 ? sumPurchases : '-'}
                          </td>
                        </React.Fragment>
                      )
                    })}
                  </tr>
                  
                  {/* Item Rows */}
                  {!isCollapsed && rows.map(row => (
                    <tr key={row.material_id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                      <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 pl-8 pr-3 py-1 font-medium truncate max-w-[280px]" title={row.material_name}>
                        <div className="flex flex-col">
                          <span className="text-slate-800 dark:text-white truncate">{row.material_name}</span>
                          <span className="text-[10px] text-slate-400">{row.material_sku}</span>
                        </div>
                      </td>
                      {row.months.map((m, i) => {
                        return (
                          <React.Fragment key={i}>
                            <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                              {m.target_qty}
                            </td>
                            <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                              {m.physical_stock}
                            </td>
                            <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-medium transition-colors ${getStockColor(m.projected_stock, m.target_qty)}`}>
                              {m.projected_stock}
                            </td>
                            <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-blue-600 font-bold bg-blue-50/30 dark:bg-blue-900/10">
                              {m.planned_purchase_qty > 0 ? m.planned_purchase_qty : '-'}
                            </td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
