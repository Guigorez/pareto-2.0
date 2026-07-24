"use client";

import React, { useState, useMemo } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { ChevronDown, ChevronRight, Folder, FolderTree } from "lucide-react";

export function Proposal11_MultiLevelTree() {
  const months = MOCK_SOP_DATA[0].months;
  
  // Keep track of which groups (family or family+category) are collapsed
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Group by Family -> Category
  const groupedData = useMemo(() => {
    const familyMap = new Map<string, Map<string, typeof MOCK_SOP_DATA>>();
    
    MOCK_SOP_DATA.forEach(row => {
      if (!familyMap.has(row.family)) {
        familyMap.set(row.family, new Map());
      }
      const catMap = familyMap.get(row.family)!;
      
      const g = catMap.get(row.category) || [];
      g.push(row);
      catMap.set(row.category, g);
    });
    
    return Array.from(familyMap.entries());
  }, []);

  const toggleGroup = (key: string) => {
    const newSet = new Set(collapsedGroups);
    if (newSet.has(key)) newSet.delete(key);
    else newSet.add(key);
    setCollapsedGroups(newSet);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white dark:bg-black text-xs">
      <div className="p-4 border-b border-slate-200 dark:border-white/10 shrink-0">
        <h2 className="text-lg font-semibold text-slate-800 dark:text-white flex items-center gap-2">
          Visão 11: Multi-Nível (Família {'>'} Categoria)
          <span className="text-[10px] font-normal px-2 py-1 bg-fuchsia-100 text-fuchsia-700 rounded-full">Foco: Profundidade</span>
        </h2>
        <p className="text-slate-500 mt-1">
          Adequado para catálogos muito grandes. Os produtos estão agrupados primeiro pela "Família" (ex: Performance) e depois pela "Categoria" (ex: Aminoácidos).
        </p>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse">
          <thead className="sticky top-0 bg-slate-50 dark:bg-[#111] shadow-sm z-20">
            <tr>
              <th className="sticky left-0 bg-slate-50 dark:bg-[#111] z-30 border-b border-r border-slate-200 dark:border-white/10 px-3 py-2 text-left font-semibold w-[320px] min-w-[320px]">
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
            {groupedData.map(([family, categoriesMap]) => {
              const familyKey = `fam_${family}`;
              const isFamilyCollapsed = collapsedGroups.has(familyKey);
              
              // Calculate family totals
              let familyRows: typeof MOCK_SOP_DATA = [];
              Array.from(categoriesMap.values()).forEach(arr => familyRows = familyRows.concat(arr));

              return (
                <React.Fragment key={familyKey}>
                  {/* Family Header Row (Level 1) */}
                  <tr 
                    className="bg-slate-200 dark:bg-white/20 cursor-pointer hover:bg-slate-300 dark:hover:bg-white/30 transition-colors"
                    onClick={() => toggleGroup(familyKey)}
                  >
                    <td className="sticky left-0 bg-slate-200 dark:bg-[#222] z-10 border-b border-r border-slate-300 dark:border-white/20 px-2 py-2 font-bold flex items-center gap-2 text-slate-900 dark:text-white uppercase tracking-wider">
                      {isFamilyCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      <FolderTree className="w-5 h-5 opacity-70" />
                      {family}
                    </td>
                    {months.map((m, i) => {
                      const sumSales = familyRows.reduce((acc, r) => acc + r.months[i].target_qty, 0);
                      const sumPurchases = familyRows.reduce((acc, r) => acc + r.months[i].planned_purchase_qty, 0);
                      return (
                        <React.Fragment key={i}>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right font-black text-slate-800 dark:text-slate-200">
                            {sumSales}
                          </td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-slate-500">-</td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-slate-500">-</td>
                          <td className="border-b border-r border-slate-300 dark:border-white/20 px-2 py-1 text-right text-blue-800 dark:text-blue-300 font-black bg-blue-200/50 dark:bg-blue-900/50">
                            {sumPurchases > 0 ? sumPurchases : '-'}
                          </td>
                        </React.Fragment>
                      )
                    })}
                  </tr>
                  
                  {/* Category Rows (Level 2) */}
                  {!isFamilyCollapsed && Array.from(categoriesMap.entries()).map(([category, rows]) => {
                    const catKey = `cat_${family}_${category}`;
                    const isCatCollapsed = collapsedGroups.has(catKey);
                    
                    return (
                      <React.Fragment key={catKey}>
                        {/* Category Header Row (Level 2) */}
                        <tr 
                          className="bg-slate-100 dark:bg-white/5 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                          onClick={() => toggleGroup(catKey)}
                        >
                          <td className="sticky left-0 bg-slate-100 dark:bg-[#1a1a1a] z-10 border-b border-r border-slate-200 dark:border-white/10 px-2 py-1.5 font-semibold flex items-center gap-1.5 text-slate-700 dark:text-slate-300 pl-6 border-l-4 border-l-slate-300 dark:border-l-white/20">
                            {isCatCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            <Folder className="w-4 h-4 opacity-70" />
                            {category}
                          </td>
                          {months.map((m, i) => {
                            const sumSales = rows.reduce((acc, r) => acc + r.months[i].target_qty, 0);
                            const sumPurchases = rows.reduce((acc, r) => acc + r.months[i].planned_purchase_qty, 0);
                            return (
                              <React.Fragment key={i}>
                                <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right font-bold text-slate-600 dark:text-slate-400">
                                  {sumSales}
                                </td>
                                <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-400">-</td>
                                <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-slate-400">-</td>
                                <td className="border-b border-r border-slate-200 dark:border-white/10 px-2 py-1 text-right text-blue-700 dark:text-blue-400 font-bold bg-blue-50/50 dark:bg-blue-900/20">
                                  {sumPurchases > 0 ? sumPurchases : '-'}
                                </td>
                              </React.Fragment>
                            )
                          })}
                        </tr>
                        
                        {/* Item Rows (Level 3) */}
                        {!isCatCollapsed && rows.map(row => (
                          <tr key={row.material_id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors group">
                            <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-100 dark:border-white/5 pl-12 pr-3 py-1 font-medium truncate max-w-[320px] border-l-4 border-l-slate-200 dark:border-l-white/10" title={row.material_name}>
                              <div className="flex flex-col">
                                <span className="text-slate-800 dark:text-white truncate">{row.material_name}</span>
                                <span className="text-[10px] text-slate-400">{row.material_sku}</span>
                              </div>
                            </td>
                            {row.months.map((m, i) => {
                              const isLowStock = m.projected_stock < 0;
                              return (
                                <React.Fragment key={i}>
                                  <td className="border-b border-r border-slate-100 dark:border-white/5 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                                    {m.target_qty}
                                  </td>
                                  <td className="border-b border-r border-slate-100 dark:border-white/5 px-2 py-1 text-right text-slate-600 dark:text-slate-400">
                                    {m.physical_stock}
                                  </td>
                                  <td className={`border-b border-r border-slate-100 dark:border-white/5 px-2 py-1 text-right font-medium ${isLowStock ? 'text-red-500 bg-red-50 dark:bg-red-950/30' : 'text-slate-800 dark:text-white'}`}>
                                    {m.projected_stock}
                                  </td>
                                  <td className="border-b border-r border-slate-100 dark:border-white/5 px-2 py-1 text-right text-blue-600 font-bold bg-blue-50/30 dark:bg-blue-900/10">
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
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
