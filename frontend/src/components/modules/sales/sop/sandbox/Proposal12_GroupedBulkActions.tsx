"use client";

import React, { useState, useMemo } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { ChevronDown, ChevronRight, Folder, Calculator, Truck } from "lucide-react";

export function Proposal12_GroupedBulkActions() {
  const months = MOCK_SOP_DATA[0].months;
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  
  // This would normally come from the server or global state, 
  // keeping local for sandbox simulation
  const [data, setData] = useState(MOCK_SOP_DATA);

  const groupedData = useMemo(() => {
    const map = new Map<string, typeof MOCK_SOP_DATA>();
    data.forEach(row => {
      const g = map.get(row.category) || [];
      g.push(row);
      map.set(row.category, g);
    });
    return Array.from(map.entries());
  }, [data]);

  const toggleGroup = (cat: string) => {
    const newSet = new Set(collapsedGroups);
    if (newSet.has(cat)) newSet.delete(cat);
    else newSet.add(cat);
    setCollapsedGroups(newSet);
  };

  // Bulk action simulation
  const applyBulkIncrease = (category: string, e: React.MouseEvent) => {
    e.stopPropagation(); // prevent toggling the group
    if(!window.confirm(`Aumentar as metas de vendas de todos os produtos de ${category} em 10%?`)) return;
    
    setData(prev => prev.map(row => {
      if (row.category === category) {
        return {
          ...row,
          months: row.months.map(m => ({
            ...m,
            target_qty: Math.round(m.target_qty * 1.1)
          }))
        };
      }
      return row;
    }));
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 12: Grouped + Ações em Massa (Bulk)
          <span className="text-[10px] font-normal px-2 py-1 bg-sky-100 text-sky-700 rounded-full">Foco: Produtividade de Edição</span>
        </h2>
        <p className="text-slate-500 mt-1">
          As linhas de Categoria deixam de ser apenas exibição de subtotais e ganham botões de ação em massa (ex: preencher compras para todo o grupo, ou inflar as metas em 10% com 1 clique).
        </p>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-20">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[300px] min-w-[300px]">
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
              
              return (
                <React.Fragment key={category}>
                  {/* Category Header Row with Bulk Actions */}
                  <tr 
                    className="bg-slate-100 dark:bg-white/10 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/20 transition-colors"
                    onClick={() => toggleGroup(category)}
                  >
                    <td className="sticky left-0 bg-slate-100 dark:bg-[#1a1a1a] z-10 border-b border-r border-slate-300 dark:border-white/20 px-2 py-1.5 font-bold flex items-center justify-between text-slate-800 dark:text-white">
                      <div className="flex items-center gap-2">
                        {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        <Folder className="w-4 h-4 text-slate-500" />
                        {category}
                      </div>
                      
                      {/* Bulk Actions Buttons */}
                      <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                        <button 
                          className="bg-white dark:bg-black border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 hover:text-emerald-600 flex items-center gap-1 shadow-sm transition-colors"
                          onClick={(e) => applyBulkIncrease(category, e)}
                          title="Aumentar metas de vendas em 10% para todos desta categoria"
                        >
                          <Calculator className="w-3 h-3" /> +10% Meta
                        </button>
                        <button 
                          className="bg-white dark:bg-black border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 hover:text-blue-600 flex items-center gap-1 shadow-sm transition-colors"
                          onClick={(e) => { e.stopPropagation(); alert("Simulação: Gerar compras para repor estoque de todo o grupo."); }}
                          title="Gerar sugestão de compras para toda a categoria"
                        >
                          <Truck className="w-3 h-3" /> Auto-Comprar
                        </button>
                      </div>
                    </td>
                    
                    {months.map((m, i) => {
                      const sumSales = rows.reduce((acc, r) => acc + r.months[i].target_qty, 0);
                      const sumPurchases = rows.reduce((acc, r) => acc + r.months[i].planned_purchase_qty, 0);
                      
                      return (
                        <React.Fragment key={i}>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right font-bold text-slate-700 dark:text-slate-300">
                            {sumSales}
                          </td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-slate-400">-</td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-slate-400">-</td>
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
                      <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 pl-8 pr-3 py-1 font-medium truncate max-w-[300px]" title={row.material_name}>
                        <div className="flex flex-col">
                          <span className="text-slate-800 dark:text-white truncate">{row.material_name}</span>
                          <span className="text-[10px] text-slate-400">{row.material_sku}</span>
                        </div>
                      </td>
                      {row.months.map((m, i) => {
                        const isLowStock = m.projected_stock < 0;
                        return (
                          <React.Fragment key={i}>
                            <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                              {m.target_qty}
                            </td>
                            <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                              {m.physical_stock}
                            </td>
                            <td className={`border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-medium ${isLowStock ? 'text-red-500 bg-red-50 dark:bg-red-950/30' : 'text-slate-800 dark:text-white'}`}>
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
