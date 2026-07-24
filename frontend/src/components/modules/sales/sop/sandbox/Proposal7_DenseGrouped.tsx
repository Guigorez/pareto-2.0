"use client";

import React, { useState, useMemo } from "react";
import { MOCK_SOP_DATA } from "./SopMockData";
import { ChevronDown, ChevronRight, Folder, Calendar, Plus, Download, Save, Search, X } from "lucide-react";

export function Proposal7_DenseGrouped() {
  const months = MOCK_SOP_DATA[0].months;
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalCollapsedGroups, setModalCollapsedGroups] = useState<Set<string>>(new Set());
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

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

  const toggleModalGroup = (cat: string) => {
    const newSet = new Set(modalCollapsedGroups);
    if (newSet.has(cat)) newSet.delete(cat);
    else newSet.add(cat);
    setModalCollapsedGroups(newSet);
  };

  const toggleSelection = (id: string, isGroup: boolean, productsInGroup: string[] = []) => {
    const newSet = new Set(selectedItems);
    if (isGroup) {
      // If group is selected, deselect all in group, else select all
      const allSelected = productsInGroup.every(p => newSet.has(p));
      productsInGroup.forEach(p => {
        if (allSelected) newSet.delete(p);
        else newSet.add(p);
      });
    } else {
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
    }
    setSelectedItems(newSet);
  };

  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

  // KPI Calculations
  const numProducts = MOCK_SOP_DATA.length;
  const numMonths = months.length;
  const totalSales = MOCK_SOP_DATA.reduce((acc, row) => acc + row.months.reduce((sum, m) => sum + m.target_qty, 0), 0);
  const totalPurchases = MOCK_SOP_DATA.reduce((acc, row) => acc + row.months.reduce((sum, m) => sum + m.planned_purchase_qty, 0), 0);
  const totalInitialStock = MOCK_SOP_DATA.reduce((acc, row) => acc + row.initial_stock, 0);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-black text-xs font-sans">
      
      {/* 1. Header with Actions */}
      <div className="p-3 bg-white dark:bg-[#111] shrink-0 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-800 dark:text-white flex items-center gap-2">
            Visão 7: Densa 3.0 (Tree Grid)
            <span className="text-[10px] font-normal px-2 py-0.5 bg-violet-100 text-violet-700 rounded-full">Foco: Hierarquia</span>
          </h2>
        </div>
        
        <div className="flex items-center gap-2">
          <button className="border border-slate-200 dark:border-white/10 px-3 py-1.5 rounded text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-white/80 flex items-center transition-colors">
            <Calendar className="w-3.5 h-3.5 mr-2 text-slate-400" /> Selecionar Data
          </button>
          <button className="border border-slate-200 dark:border-white/10 px-3 py-1.5 rounded text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-white/80 flex items-center transition-colors">
            <Plus className="w-3.5 h-3.5 mr-2 text-slate-400" /> Adicionar Meses
          </button>
          <button className="bg-slate-900 dark:bg-white/10 px-3 py-1.5 rounded text-[11px] font-medium hover:bg-black dark:hover:bg-white/20 text-white flex items-center transition-colors">
            <Download className="w-3.5 h-3.5 mr-2 text-slate-300" /> Exportar Compras
          </button>
          <button className="bg-emerald-500 text-white px-4 py-1.5 rounded text-[11px] font-semibold hover:bg-emerald-600 transition-colors flex items-center shadow-sm">
            <Save className="w-3.5 h-3.5 mr-2" /> Salvar
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col px-3 pb-3 pt-2 gap-2 overflow-hidden">
        
        {/* 2. KPI Strip */}
        <div className="shrink-0 flex items-center bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-md shadow-sm overflow-hidden divide-x divide-slate-100 dark:divide-white/5">
          <div className="p-3 flex-1">
            <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Produtos</div>
            <div className="text-lg font-bold text-slate-800 dark:text-slate-200">{numProducts}</div>
          </div>
          <div className="p-3 flex-1">
            <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Meses Analisados</div>
            <div className="text-lg font-bold text-slate-800 dark:text-slate-200">{numMonths}</div>
          </div>
          <div className="p-3 flex-1">
            <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Meta Vendas Total</div>
            <div className="text-lg font-bold text-blue-600 dark:text-blue-400">{totalSales.toLocaleString()}</div>
          </div>
          <div className="p-3 flex-1">
            <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Compras Planejadas</div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{totalPurchases.toLocaleString()}</div>
          </div>
          <div className="p-3 flex-1">
            <div className="text-[9px] uppercase tracking-wider font-bold text-slate-400 mb-1">Estoque Inicial Total</div>
            <div className="text-lg font-bold text-amber-500 dark:text-amber-400">{totalInitialStock.toLocaleString()}</div>
          </div>
        </div>

        {/* Table Container with Tab Bar */}
        <div className="flex-1 flex flex-col bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/10 rounded-md shadow-sm overflow-hidden">
          
          {/* 3. Tab Bar */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111] shrink-0">
            <div className="flex">
              <div className="px-4 py-2.5 text-[11px] font-bold text-slate-800 dark:text-white border-b-2 border-slate-800 dark:border-white cursor-pointer">
                Mockup Geral
              </div>
              <div className="px-4 py-2.5 text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer flex items-center">
                <Plus className="w-3 h-3 mr-1" /> NOVA ABA
              </div>
            </div>
            <div className="flex items-center gap-3 px-3 py-1.5">
              <button 
                className="text-[10px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center uppercase tracking-wider"
                onClick={() => setIsAddModalOpen(true)}
              >
                <Plus className="w-3 h-3 mr-1" /> Produto
              </button>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Buscar SKU..." 
                  className="pl-7 pr-3 py-1 bg-white dark:bg-black border border-slate-200 dark:border-white/10 rounded text-[11px] w-48 outline-none focus:border-blue-500"
                />
              </div>
            </div>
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
                  {monthNames[m.month - 1]} / {m.year}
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
              
              // Calculate category totals (simplified for mock purposes)
              return (
                <React.Fragment key={category}>
                  {/* Category Header Row */}
                  <tr 
                    className="bg-slate-100 dark:bg-white/10 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/20 transition-colors"
                    onClick={() => toggleGroup(category)}
                  >
                    <td className="sticky left-0 bg-slate-100 dark:bg-[#1a1a1a] z-10 border-b border-r border-slate-300 dark:border-white/20 px-2 py-2 font-bold flex items-center gap-2 text-slate-800 dark:text-white">
                      {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      <Folder className="w-4 h-4 text-slate-500" />
                      {category} <span className="text-[10px] text-slate-500 ml-2">({rows.length} itens)</span>
                    </td>
                    {months.map((m, i) => {
                      // Sum for category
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
                      <td className="sticky left-0 bg-white group-hover:bg-slate-50 dark:bg-black dark:group-hover:bg-[#0a0a0a] z-10 border-b border-r border-slate-200 dark:border-white/10 pl-8 pr-3 py-1 font-medium truncate max-w-[280px]" title={row.material_name}>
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

    {/* Add Products Modal */}
    {isAddModalOpen && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
        <div className="bg-white dark:bg-slate-900 rounded-lg shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95 duration-200">
          
          <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-white/5">
            <h3 className="text-xl font-semibold text-slate-800 dark:text-white">Adicionar Produtos à Aba</h3>
            <button 
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition-colors"
              onClick={() => setIsAddModalOpen(false)}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 border-b border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-black/20">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Buscar por nome ou SKU..." 
                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-black border border-blue-400 dark:border-blue-500 rounded-md outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 transition-all text-sm"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto p-5">
            <div className="border border-slate-100 dark:border-white/5 rounded-md overflow-hidden bg-white dark:bg-[#0a0a0a]">
              <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-slate-50 dark:bg-[#111] border-b border-slate-100 dark:border-white/5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <div className="col-span-1 text-center">Sel.</div>
                <div className="col-span-3">SKU</div>
                <div className="col-span-8">Produto</div>
              </div>

              <div className="divide-y divide-slate-50 dark:divide-white/5">
                {groupedData.map(([category, rows]) => {
                  const isCollapsed = modalCollapsedGroups.has(category);
                  const productsInGroup = rows.map(r => r.material_id.toString());
                  const allSelected = productsInGroup.every(p => selectedItems.has(p));
                  const someSelected = productsInGroup.some(p => selectedItems.has(p));
                  
                  return (
                    <React.Fragment key={`modal_${category}`}>
                      {/* Group Header */}
                      <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-slate-50/80 dark:bg-white/[0.02] items-center group hover:bg-slate-100 dark:hover:bg-white/5 transition-colors">
                        <div className="col-span-1 flex justify-center">
                          <input 
                            type="checkbox" 
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                            checked={allSelected}
                            ref={el => { if(el) el.indeterminate = someSelected && !allSelected }}
                            onChange={() => toggleSelection(category, true, productsInGroup)}
                          />
                        </div>
                        <div 
                          className="col-span-11 flex items-center gap-2 cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-300"
                          onClick={() => toggleModalGroup(category)}
                        >
                          {isCollapsed ? <ChevronRight className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                          <Folder className="w-4 h-4 text-slate-400" />
                          {category}
                          <span className="text-xs text-slate-400 font-normal ml-2">({rows.length} itens)</span>
                        </div>
                      </div>

                      {/* Items */}
                      {!isCollapsed && rows.map(row => (
                        <div key={`modal_item_${row.material_id}`} className="grid grid-cols-12 gap-4 px-4 py-2.5 items-center hover:bg-slate-50 dark:hover:bg-white/5 transition-colors pl-8">
                          <div className="col-span-1 flex justify-center">
                            <input 
                              type="checkbox" 
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                              checked={selectedItems.has(row.material_id.toString())}
                              onChange={() => toggleSelection(row.material_id.toString(), false)}
                            />
                          </div>
                          <div className="col-span-3 text-xs text-slate-500 font-mono">
                            {row.material_sku}
                          </div>
                          <div className="col-span-8 text-sm text-slate-700 dark:text-slate-200 truncate">
                            {row.material_name}
                          </div>
                        </div>
                      ))}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-5 border-t border-slate-100 dark:border-white/5 bg-white dark:bg-slate-900 flex items-center justify-between">
            <div className="text-sm font-semibold text-blue-600 dark:text-blue-400">
              {selectedItems.size} SELECIONADO(S)
            </div>
            <div className="flex gap-3">
              <button 
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded-md transition-colors"
                onClick={() => setIsAddModalOpen(false)}
              >
                Cancelar
              </button>
              <button 
                className="px-6 py-2 text-sm font-bold text-white bg-slate-500 hover:bg-slate-600 dark:bg-slate-600 dark:hover:bg-slate-500 rounded-md transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={selectedItems.size === 0}
                onClick={() => setIsAddModalOpen(false)}
              >
                ADICIONAR
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

  </div>
</div>
  );
}
