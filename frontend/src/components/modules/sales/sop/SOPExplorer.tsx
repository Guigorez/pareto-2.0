"use client";

import React, { useState, useEffect, useCallback } from "react";
import api from "@/services/api";
import { toast } from "sonner";
import { Loader2, Calendar, Plus, Download, Save } from "lucide-react";
import { 
  SOPSheet, SOPMatrixResponse, SOPMatrixRow, SOPMonthData 
} from "./types";
import { SOPTabBar } from "./SOPTabBar";
import { SOPKPIStrip } from "./SOPKPIStrip";
import { SOPTable } from "./SOPTable";
import { AddProductDialog } from "./AddProductDialog";

export default function SOPExplorer() {
  const [sheets, setSheets] = useState<SOPSheet[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<number | null>(null);
  
  const [matrixData, setMatrixData] = useState<SOPMatrixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Pending changes for batch save
  const [pendingUpdates, setPendingUpdates] = useState<Map<string, {
    material_id: number;
    year: number;
    month: number;
    target_qty?: number;
    planned_purchase_qty?: number;
  }>>(new Map());
  
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Load sheets on mount
  useEffect(() => {
    loadSheets();
  }, []);

  const loadSheets = async () => {
    try {
      const { data } = await api.get("/sales/sop/sheets");
      setSheets(data);
      if (data.length > 0 && !activeSheetId) {
        setActiveSheetId(data[0].id);
      } else if (data.length === 0) {
        setLoading(false);
      }
    } catch (error) {
      toast.error("Erro ao carregar abas do S&OP");
      setLoading(false);
    }
  };

  const activeSheet = sheets.find(s => s.id === activeSheetId);

  const loadMatrix = useCallback(async () => {
    if (!activeSheet) {
      setMatrixData(null);
      return;
    }
    setLoading(true);
    setPendingUpdates(new Map());
    try {
      const { data } = await api.get(
        `/sales/sop/matrix?sheet_id=${activeSheet.id}&start_year=${activeSheet.start_year}&start_month=${activeSheet.start_month}&end_year=${activeSheet.end_year}&end_month=${activeSheet.end_month}`
      );
      setMatrixData(data);
    } catch (error) {
      toast.error("Erro ao carregar matriz");
    } finally {
      setLoading(false);
    }
  }, [activeSheet]);

  useEffect(() => {
    if (activeSheetId) {
      loadMatrix();
    }
  }, [activeSheetId, loadMatrix]);

  // Sheet operations
  const handleCreateSheet = async (name: string) => {
    const today = new Date();
    try {
      const { data } = await api.post("/sales/sop/sheets", {
        name,
        start_year: today.getFullYear(),
        start_month: 1,
        end_year: today.getFullYear(),
        end_month: 12
      });
      setSheets([...sheets, data]);
      setActiveSheetId(data.id);
      toast.success("Aba criada");
    } catch (error) {
      toast.error("Erro ao criar aba");
    }
  };

  const handleUpdateSheet = async (id: number, name: string) => {
    try {
      const { data } = await api.put(`/sales/sop/sheets/${id}`, { name });
      setSheets(sheets.map(s => s.id === id ? data : s));
      toast.success("Aba atualizada");
    } catch (error) {
      toast.error("Erro ao atualizar aba");
    }
  };

  const handleDeleteSheet = async (id: number) => {
    if (!window.confirm("Deseja excluir esta aba e remover seus produtos?")) return;
    try {
      await api.delete(`/sales/sop/sheets/${id}`);
      setSheets(sheets.filter(s => s.id !== id));
      if (activeSheetId === id) setActiveSheetId(sheets[0]?.id || null);
      toast.success("Aba excluída");
    } catch (error) {
      toast.error("Erro ao excluir aba");
    }
  };

  const handlePeriodChange = async (sy: number, sm: number, ey: number, em: number) => {
    if (!activeSheetId) return;
    try {
      const { data } = await api.put(`/sales/sop/sheets/${activeSheetId}`, {
        start_year: sy,
        start_month: sm,
        end_year: ey,
        end_month: em
      });
      setSheets(sheets.map(s => s.id === activeSheetId ? data : s));
    } catch (error) {
      toast.error("Erro ao alterar período");
    }
  };

  const handleAddMonth = () => {
    if (!activeSheet) return;
    let ey = activeSheet.end_year;
    let em = activeSheet.end_month + 1;
    if (em > 12) {
      em = 1;
      ey += 1;
    }
    handlePeriodChange(activeSheet.start_year, activeSheet.start_month, ey, em);
  };

  const handleRemoveProduct = async (materialId: number) => {
    if (!activeSheetId) return;
    if (!window.confirm("Remover este produto da aba? (As metas não serão apagadas do banco)")) return;
    try {
      await api.delete(`/sales/sop/sheets/${activeSheetId}/products/${materialId}`);
      toast.success("Produto removido da aba");
      loadMatrix();
    } catch (error) {
      toast.error("Erro ao remover produto");
    }
  };

  // Matrix data updates
  const handleUpdateMonth = (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => {
    if (!matrixData) return;
    
    // Update local state immediately for fast UI response
    const newRows = [...matrixData.rows];
    const rowIdx = newRows.findIndex(r => r.material_id === materialId);
    if (rowIdx === -1) return;
    
    const row = { ...newRows[rowIdx] };
    const monthIdx = row.months.findIndex(m => m.year === year && m.month === month);
    if (monthIdx === -1) return;
    
    const mData = { ...row.months[monthIdx], ...updates };
    
    row.months = [...row.months];
    row.months[monthIdx] = mData;
    
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    
    for (let i = monthIdx; i < row.months.length; i++) {
      const cur = { ...row.months[i] };
      
      const isPast = (cur.year < currentYear) || (cur.year === currentYear && cur.month < currentMonth);
      const isCurrent = (cur.year === currentYear && cur.month === currentMonth);
      
      let prevVenda = 0;
      let startStock = 0;
      
      if (i === 0) {
        startStock = row.initial_stock;
      } else {
        const prev = row.months[i-1];
        const prevIsPast = (prev.year < currentYear) || (prev.year === currentYear && prev.month < currentMonth);
        const prevIsCurrent = (prev.year === currentYear && prev.month === currentMonth);
        
        if (prevIsPast) {
          prevVenda = prev.consolidated_qty;
        } else if (prevIsCurrent) {
          prevVenda = Math.max(prev.consolidated_qty, prev.forecast_qty, prev.target_qty);
        } else {
          prevVenda = prev.target_qty;
        }
        
        startStock = prev.projected_stock;
      }
      
      cur.physical_stock = startStock;
      
      let currVenda = 0;
      if (isPast) {
        currVenda = cur.consolidated_qty;
      } else if (isCurrent) {
        currVenda = Math.max(cur.consolidated_qty, cur.forecast_qty, cur.target_qty);
      } else {
        currVenda = cur.target_qty;
      }
      
      cur.projected_stock = cur.physical_stock - currVenda + cur.planned_purchase_qty;
      
      row.months[i] = cur;
    }
    
    newRows[rowIdx] = row;
    setMatrixData({ rows: newRows });
    
    // Add to pending updates
    const key = `${materialId}-${year}-${month}`;
    const existing = pendingUpdates.get(key) || { material_id: materialId, year, month };
    if (updates.target_qty !== undefined) existing.target_qty = updates.target_qty;
    if (updates.planned_purchase_qty !== undefined) existing.planned_purchase_qty = updates.planned_purchase_qty;
    
    setPendingUpdates(new Map(pendingUpdates).set(key, existing));
  };

  const handleSave = async () => {
    if (pendingUpdates.size === 0) return;
    setIsSaving(true);
    try {
      const updates = Array.from(pendingUpdates.values());
      await api.post("/sales/sop/targets", { updates });
      toast.success("Metas salvas com sucesso!");
      setPendingUpdates(new Map());
      // Refresh to get official server numbers
      loadMatrix();
    } catch (error) {
      toast.error("Erro ao salvar metas");
    } finally {
      setIsSaving(false);
    }
  };

  const handleExport = async () => {
    if (!activeSheet) return;
    
    if (!window.confirm(`Deseja gerar as Operações de Importação para as compras planejadas do ano ${activeSheet.start_year}?`)) {
      return;
    }
    
    setIsExporting(true);
    try {
      const { data } = await api.post("/sales/sop/export-purchase", { year: activeSheet.start_year });
      toast.success(
        <div className="flex flex-col gap-1">
          <span className="font-bold">{data.message}</span>
          <a href="/purchases" className="text-xs underline text-emerald-100 hover:text-white">Ir para Compras</a>
        </div>
      );
    } catch (error) {
      toast.error("Erro ao exportar compras");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-[calc(100vh-64px)] w-full bg-white dark:bg-[#000000] font-sans transition-colors">
      
      {/* Global Header */}
      <div className="flex items-center justify-end px-2 py-2 bg-white dark:bg-[#000000] shrink-0 sticky top-0 z-50 transition-colors">
        {activeSheet && (
          <div className="flex items-center gap-2">
            <button 
              onClick={() => {}}
              disabled={loading}
              className="border border-slate-200 dark:border-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-white/80 flex items-center transition-colors disabled:opacity-50"
            >
              <Calendar className="w-3 h-3 mr-2 text-slate-400 dark:text-white/50" /> Selecionar Data
            </button>
            <button 
              onClick={handleAddMonth}
              disabled={loading}
              className="border border-slate-200 dark:border-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-white/80 flex items-center transition-colors disabled:opacity-50"
            >
              <Plus className="w-3 h-3 mr-2 text-slate-400 dark:text-white/50" /> Adicionar Meses
            </button>
            <button 
              onClick={handleExport}
              disabled={loading || isExporting}
              className="bg-slate-900 dark:bg-white/10 px-3 py-1.5 rounded-md text-xs hover:bg-black dark:hover:bg-white/20 text-white flex items-center transition-colors disabled:opacity-50"
            >
              {isExporting ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Download className="w-3 h-3 mr-2 text-slate-300 dark:text-white/70" />}
              Exportar Compras
            </button>
            <button
              onClick={handleSave}
              disabled={pendingUpdates.size === 0 || isSaving}
              className="bg-emerald-600 text-white px-4 py-1.5 rounded-md text-xs font-semibold hover:bg-emerald-700 transition-all disabled:opacity-50 flex items-center shadow-sm relative ml-1"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> : <Save className="w-3.5 h-3.5 mr-2" />}
              Salvar
              {pendingUpdates.size > 0 && !isSaving && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border-2 border-slate-50 animate-pulse" />
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col px-2 pt-2 pb-2 gap-2">
        
        {loading ? (
           <div className="flex-1 flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-white/50">
                 <Loader2 className="w-6 h-6 animate-spin" />
                 <span className="text-[11px] font-bold uppercase tracking-widest">Carregando matriz...</span>
              </div>
           </div>
        ) : matrixData && activeSheet ? (
          <>
            <SOPKPIStrip 
              productsCount={matrixData.rows.length}
              monthsCount={activeSheet.end_month - activeSheet.start_month + 1 + (activeSheet.end_year - activeSheet.start_year) * 12}
              rows={matrixData.rows}
            />
            
            <div className="shrink-0 border border-slate-200 dark:border-white/[0.08] rounded-md bg-white dark:bg-[#0a0a0a] shadow-sm flex flex-col transition-colors">
              <SOPTabBar 
                sheets={sheets}
                activeSheetId={activeSheetId}
                onSelect={setActiveSheetId}
                onCreate={handleCreateSheet}
                onUpdate={handleUpdateSheet}
                onDelete={handleDeleteSheet}
                onAddProduct={() => setIsAddProductOpen(true)}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
              />
              
              <SOPTable 
                rows={matrixData.rows}
                searchTerm={searchTerm}
                onRemoveProduct={handleRemoveProduct}
                onUpdateMonth={handleUpdateMonth}
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400 dark:text-white/50 text-sm">
            {sheets.length === 0 ? "Crie uma nova aba para começar" : "Selecione uma aba"}
          </div>
        )}
      </div>

      {activeSheetId && (
        <AddProductDialog 
          isOpen={isAddProductOpen}
          onClose={() => setIsAddProductOpen(false)}
          sheetId={activeSheetId}
          onAdded={() => loadMatrix()}
        />
      )}
    </div>
  );
}
